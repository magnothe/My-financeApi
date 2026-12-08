const { Op, QueryTypes } = require('sequelize');
const {
  CreditCard, Invoice, Purchase, Installment, FinancialMovement, Category, Account, sequelize,
} = require('../models');
const AppError = require('../utils/AppError');
const { toCents, centsToDecimal, centsToNumber, splitInstallments, percent } = require('../utils/money');
const { today } = require('../utils/date');
const { invoiceDates, installmentPeriods } = require('../utils/schedule');
const { serialize } = require('../utils/serialize');
const accountService = require('./accountService');
const categoryService = require('./categoryService');

// ===================================================================
// Cartões
// ===================================================================

/** RN049: comprometido = parcelas ainda não liquidadas (pendentes) de compras ativas. */
async function committedMap(userId, cardId) {
  const rows = await sequelize.query(
    `SELECT p.credit_card_id, COALESCE(SUM(i.amount), 0) AS committed
       FROM installments i JOIN purchases p ON p.id = i.purchase_id
      WHERE p.user_id = :userId AND i.status = 'pending' ${cardId ? 'AND p.credit_card_id = :cardId' : ''}
      GROUP BY p.credit_card_id`,
    { replacements: { userId, cardId }, type: QueryTypes.SELECT },
  );
  return new Map(rows.map((r) => [r.credit_card_id, toCents(r.committed)]));
}

async function invoiceTotals(invoiceIds) {
  if (!invoiceIds.length) return new Map();
  const rows = await sequelize.query(
    `SELECT invoice_id, COALESCE(SUM(amount) FILTER (WHERE status <> 'cancelled'), 0) AS total, COUNT(*) FILTER (WHERE status <> 'cancelled') AS items
       FROM installments WHERE invoice_id IN (:invoiceIds) GROUP BY invoice_id`,
    { replacements: { invoiceIds }, type: QueryTypes.SELECT },
  );
  return new Map(rows.map((r) => [r.invoice_id, { total: toCents(r.total), items: Number(r.items) }]));
}

function serializeInvoice(inv, totals) {
  const t = totals.get(inv.id) || { total: 0, items: 0 };
  // Fatura paga mantém o valor efetivamente pago
  const totalCents = inv.status === 'paid' ? toCents(inv.total_amount) : t.total;
  return { ...serialize(inv), total_amount: centsToNumber(totalCents), items_count: t.items, effective_status: inv.effectiveStatus };
}

/** Fatura atual = a primeira ainda não fechada (aceitando compras). */
async function currentInvoice(card) {
  const inv = await Invoice.findOne({
    where: { credit_card_id: card.id, closing_date: { [Op.gte]: today() } },
    order: [['closing_date', 'ASC']],
  });
  if (!inv) return null;
  return serializeInvoice(inv, await invoiceTotals([inv.id]));
}

/** Próxima fatura a pagar (fechada/vencida e não paga). */
async function invoiceToPay(card) {
  const inv = await Invoice.findOne({
    where: { credit_card_id: card.id, status: 'open', closing_date: { [Op.lt]: today() } },
    order: [['due_date', 'ASC']],
  });
  if (!inv) return null;
  const totals = await invoiceTotals([inv.id]);
  return (totals.get(inv.id)?.total || 0) > 0 ? serializeInvoice(inv, totals) : null;
}

async function withSummary(card, committed) {
  const limit = toCents(card.credit_limit);
  const used = committed.get(card.id) || 0;
  return {
    ...serialize(card),
    used_limit: centsToNumber(used),
    available_limit: centsToNumber(limit - used),
    used_percent: percent(used, limit),
    current_invoice: await currentInvoice(card),
    invoice_to_pay: await invoiceToPay(card),
  };
}

async function list(userId, { status }) {
  const where = { user_id: userId };
  if (status !== 'all') where.status = status;
  const cards = await CreditCard.findAll({ where, include: [{ model: Account, as: 'account', attributes: ['id', 'name'] }], order: [['status', 'ASC'], ['name', 'ASC']] });
  const committed = await committedMap(userId);
  return Promise.all(cards.map((c) => withSummary(c, committed)));
}

async function findCard(userId, id, options = {}) {
  const card = await CreditCard.findOne({ where: { id, user_id: userId }, ...options });
  if (!card) throw AppError.notFound('Cartão não encontrado.');
  return card;
}

async function get(userId, id) {
  const card = await findCard(userId, id, { include: [{ model: Account, as: 'account', attributes: ['id', 'name'] }] });
  return withSummary(card, await committedMap(userId, card.id));
}

async function create(userId, data) {
  await accountService.assertUsable(userId, data.account_id);
  const card = await CreditCard.create({ ...data, user_id: userId, credit_limit: centsToDecimal(data.credit_limit), status: 'active' });
  return get(userId, card.id);
}

/** Mudanças de fechamento/vencimento valem para faturas futuras; as já criadas mantêm suas datas. */
async function update(userId, id, data) {
  const card = await findCard(userId, id);
  if (data.account_id) await accountService.assertUsable(userId, data.account_id);
  const patch = { ...data };
  if (patch.credit_limit !== undefined) patch.credit_limit = centsToDecimal(patch.credit_limit);
  await card.update(patch);
  return get(userId, id);
}

async function remove(userId, id) {
  const card = await findCard(userId, id);
  const purchases = await Purchase.count({ where: { credit_card_id: card.id } });
  if (purchases > 0) {
    await card.update({ status: 'inactive' });
    return { action: 'deactivated', message: 'O cartão possui compras e foi desativado.' };
  }
  await Invoice.destroy({ where: { credit_card_id: card.id } });
  await card.destroy();
  return { action: 'deleted', message: 'Cartão excluído.' };
}

// ===================================================================
// Faturas
// ===================================================================

/** Busca ou cria a fatura de um mês de referência (RN047). */
async function ensureInvoice(card, period, transaction) {
  const dates = invoiceDates(period, card.closing_day, card.due_day);
  const [invoice] = await Invoice.findOrCreate({
    where: { credit_card_id: card.id, reference_year: period.year, reference_month: period.month },
    defaults: { user_id: card.user_id, ...dates, status: 'open', total_amount: 0 },
    transaction,
  });
  return invoice;
}

async function listInvoices(userId, cardId) {
  const card = await findCard(userId, cardId);
  // Garante que a fatura atual exista mesmo sem compras, para o usuário enxergá-la
  const now = today();
  const [y, m, d] = now.split('-').map(Number);
  const period = d > card.closing_day ? { year: m === 12 ? y + 1 : y, month: m === 12 ? 1 : m + 1 } : { year: y, month: m };
  if (card.status === 'active') await ensureInvoice(card, period);

  const invoices = await Invoice.findAll({ where: { credit_card_id: card.id }, order: [['reference_year', 'DESC'], ['reference_month', 'DESC']] });
  const totals = await invoiceTotals(invoices.map((i) => i.id));
  return invoices.map((i) => serializeInvoice(i, totals));
}

async function listAllInvoices(userId, { status }) {
  const invoices = await Invoice.findAll({
    where: { user_id: userId },
    include: [{ model: CreditCard, as: 'card', attributes: ['id', 'name', 'color', 'last_digits', 'account_id'] }],
    order: [['due_date', 'DESC']],
  });
  const totals = await invoiceTotals(invoices.map((i) => i.id));
  const data = invoices
    .map((i) => serializeInvoice(i, totals))
    .filter((i) => i.items_count > 0 || i.status === 'paid' || i.effective_status === 'open');
  return status ? data.filter((i) => i.effective_status === status) : data;
}

async function getInvoice(userId, id) {
  const invoice = await Invoice.findOne({
    where: { id, user_id: userId },
    include: [
      { model: CreditCard, as: 'card', attributes: ['id', 'name', 'color', 'last_digits', 'account_id', 'closing_day', 'due_day'] },
      { model: Account, as: 'paymentAccount', attributes: ['id', 'name'] },
      {
        model: Installment,
        as: 'installments',
        include: [{
          model: Purchase,
          as: 'purchase',
          attributes: ['id', 'description', 'purchase_date', 'installments_count', 'total_amount', 'status'],
          include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'color', 'icon'] }],
        }],
      },
    ],
    order: [[{ model: Installment, as: 'installments' }, 'due_date', 'ASC'], [{ model: Installment, as: 'installments' }, 'id', 'ASC']],
  });
  if (!invoice) throw AppError.notFound('Fatura não encontrada.');
  return serializeInvoice(invoice, await invoiceTotals([invoice.id]));
}

/**
 * RN050/RN051: pagar a fatura gera UMA saída na conta escolhida e liquida as parcelas.
 * Não cria despesa: as compras já são as despesas (ver VIEW expense_entries).
 */
async function payInvoice(userId, id, { account_id: accountId, payment_date: paymentDate }) {
  await sequelize.transaction(async (transaction) => {
    const invoice = await Invoice.findOne({ where: { id, user_id: userId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!invoice) throw AppError.notFound('Fatura não encontrada.');
    if (invoice.status === 'paid') throw AppError.conflict('Esta fatura já foi paga.');
    if (today() <= invoice.closing_date) throw AppError.badRequest('A fatura ainda está aberta. Ela pode ser paga após o fechamento.');

    const totalCents = (await invoiceTotals([invoice.id])).get(invoice.id)?.total || 0;
    if (totalCents <= 0) throw AppError.badRequest('Fatura sem valor a pagar.');

    const card = await CreditCard.findByPk(invoice.credit_card_id, { transaction });
    const account = await accountService.assertUsable(userId, accountId || card.account_id, transaction);
    const date = paymentDate || today();

    await Installment.update({ status: 'paid' }, { where: { invoice_id: invoice.id, status: 'pending' }, transaction });
    await invoice.update({ status: 'paid', paid_at: date, payment_account_id: account.id, total_amount: centsToDecimal(totalCents) }, { transaction });
    await FinancialMovement.create({
      user_id: userId,
      account_id: account.id,
      invoice_id: invoice.id,
      type: 'out',
      kind: 'origin',
      amount: centsToDecimal(totalCents),
      movement_date: date,
      description: `Fatura ${card.name} ${String(invoice.reference_month).padStart(2, '0')}/${invoice.reference_year}`,
    }, { transaction });
  });
  return getInvoice(userId, id);
}

// ===================================================================
// Compras parceladas
// ===================================================================

const PURCHASE_INCLUDE = [
  { model: CreditCard, as: 'card', attributes: ['id', 'name', 'color', 'last_digits'] },
  { model: Category, as: 'category', attributes: ['id', 'name', 'color', 'icon'] },
];

async function purchaseProgress(purchaseIds) {
  if (!purchaseIds.length) return new Map();
  const rows = await sequelize.query(
    `SELECT purchase_id,
            COUNT(*) FILTER (WHERE status = 'paid')      AS paid,
            COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
            COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
            COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS remaining
       FROM installments WHERE purchase_id IN (:purchaseIds) GROUP BY purchase_id`,
    { replacements: { purchaseIds }, type: QueryTypes.SELECT },
  );
  return new Map(rows.map((r) => [r.purchase_id, {
    paid_installments: Number(r.paid), pending_installments: Number(r.pending), cancelled_installments: Number(r.cancelled), remaining_amount: centsToNumber(toCents(r.remaining)),
  }]));
}

async function listPurchases(userId, f) {
  const where = { user_id: userId };
  if (f.credit_card_id) where.credit_card_id = f.credit_card_id;
  if (f.status) where.status = f.status;
  if (f.start_date || f.end_date) {
    where.purchase_date = {};
    if (f.start_date) where.purchase_date[Op.gte] = f.start_date;
    if (f.end_date) where.purchase_date[Op.lte] = f.end_date;
  }
  const { rows, count } = await Purchase.findAndCountAll({
    where, include: PURCHASE_INCLUDE, order: [['purchase_date', 'DESC'], ['id', 'DESC']], limit: f.limit, offset: (f.page - 1) * f.limit,
  });
  const progress = await purchaseProgress(rows.map((p) => p.id));
  return {
    data: rows.map((p) => ({ ...serialize(p), ...progress.get(p.id) })),
    meta: { page: f.page, limit: f.limit, total: count, pages: Math.ceil(count / f.limit) },
  };
}

async function getPurchase(userId, id) {
  const purchase = await Purchase.findOne({ where: { id, user_id: userId }, include: PURCHASE_INCLUDE });
  if (!purchase) throw AppError.notFound('Compra não encontrada.');
  const progress = await purchaseProgress([purchase.id]);
  return { ...serialize(purchase), ...progress.get(purchase.id) };
}

/** RN056: todas as parcelas de uma compra, com a fatura de cada uma. */
async function listInstallments(userId, id) {
  const purchase = await Purchase.findOne({ where: { id, user_id: userId } });
  if (!purchase) throw AppError.notFound('Compra não encontrada.');
  const rows = await Installment.findAll({
    where: { purchase_id: purchase.id },
    include: [{ model: Invoice, as: 'invoice', attributes: ['id', 'reference_month', 'reference_year', 'due_date', 'status', 'closing_date'] }],
    order: [['installment_number', 'ASC']],
  });
  return rows.map((r) => ({ ...serialize(r), invoice: r.invoice ? { ...serialize(r.invoice), effective_status: r.invoice.effectiveStatus } : null }));
}

/**
 * Registra a compra e gera as parcelas (RN052-RN055):
 * soma exata via centavos, cada parcela na fatura do respectivo mês e limite validado (RN049).
 */
async function createPurchase(userId, data) {
  const id = await sequelize.transaction(async (transaction) => {
    const card = await CreditCard.findOne({ where: { id: data.credit_card_id, user_id: userId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!card) throw AppError.badRequest('Cartão inválido.', [{ field: 'credit_card_id', message: 'Cartão não encontrado' }]);
    if (card.status !== 'active') throw AppError.badRequest('O cartão está desativado.');
    await categoryService.assertUsable(userId, data.category_id, 'expense', transaction);

    const committed = (await committedMap(userId, card.id)).get(card.id) || 0;
    const available = toCents(card.credit_limit) - committed;
    if (data.total_amount > available) {
      throw AppError.badRequest(`Limite insuficiente. Disponível: R$ ${centsToDecimal(available).replace('.', ',')}.`);
    }

    const purchase = await Purchase.create({
      user_id: userId,
      credit_card_id: card.id,
      category_id: data.category_id,
      description: data.description,
      total_amount: centsToDecimal(data.total_amount),
      purchase_date: data.purchase_date,
      installments_count: data.installments_count,
      notes: data.notes,
      status: 'active',
    }, { transaction });

    const amounts = splitInstallments(data.total_amount, data.installments_count);
    const periods = installmentPeriods(data.purchase_date, card.closing_day, data.installments_count);
    for (let i = 0; i < amounts.length; i += 1) {
      const invoice = await ensureInvoice(card, periods[i], transaction);
      if (invoice.status === 'paid') {
        throw AppError.conflict(`A fatura ${String(periods[i].month).padStart(2, '0')}/${periods[i].year} já foi paga e não aceita novas parcelas.`);
      }
      await Installment.create({
        purchase_id: purchase.id,
        invoice_id: invoice.id,
        installment_number: i + 1,
        amount: centsToDecimal(amounts[i]),
        due_date: invoice.due_date,
        status: 'pending',
      }, { transaction });
    }
    return purchase.id;
  });
  return getPurchase(userId, id);
}

/**
 * RN057: cancela as parcelas ainda não pagas (liberando o limite) e preserva as que já
 * estão em faturas pagas, mantendo o histórico.
 */
async function cancelPurchase(userId, id) {
  return sequelize.transaction(async (transaction) => {
    const purchase = await Purchase.findOne({ where: { id, user_id: userId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!purchase) throw AppError.notFound('Compra não encontrada.');
    if (purchase.status === 'cancelled') throw AppError.conflict('Compra já cancelada.');
    const [cancelled] = await Installment.update({ status: 'cancelled' }, { where: { purchase_id: purchase.id, status: 'pending' }, transaction });
    if (cancelled === 0) throw AppError.conflict('Todas as parcelas desta compra já foram pagas.');
    await purchase.update({ status: 'cancelled' }, { transaction });
    const paid = await Installment.count({ where: { purchase_id: purchase.id, status: 'paid' }, transaction });
    return {
      action: 'cancelled',
      message: paid
        ? `Compra cancelada: ${cancelled} parcela(s) removida(s) das faturas; ${paid} já paga(s) mantida(s) no histórico.`
        : 'Compra cancelada e limite liberado.',
    };
  });
}

module.exports = {
  list, get, create, update, remove,
  listInvoices, listAllInvoices, getInvoice, payInvoice,
  listPurchases, getPurchase, listInstallments, createPurchase, cancelPurchase,
  committedMap,
};

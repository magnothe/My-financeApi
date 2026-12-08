const { Op, fn, col, where: sqlWhere } = require('sequelize');
const { Transaction, FinancialMovement, Account, Category, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { centsToDecimal, toCents, centsToNumber } = require('../utils/money');
const { today } = require('../utils/date');
const { serializeTransaction } = require('../utils/serialize');
const accountService = require('./accountService');
const categoryService = require('./categoryService');

const INCLUDE = [
  { model: Category, as: 'category', attributes: ['id', 'name', 'color', 'icon', 'type'] },
  { model: Account, as: 'account', attributes: ['id', 'name', 'type', 'color'] },
];

const SETTLED_STATUS = { income: 'received', expense: 'paid' };
const MOVEMENT_TYPE = { income: 'in', expense: 'out' };

/** Condição SQL de "vencida" (RN037). */
const overdueCondition = () => ({
  type: 'expense',
  status: 'pending',
  [Op.and]: [sqlWhere(fn('COALESCE', col('Transaction.due_date'), col('Transaction.competence_date')), { [Op.lt]: today() })],
});

function buildWhere(userId, f) {
  const where = { user_id: userId };
  const and = [];
  if (f.type) where.type = f.type;
  if (f.category_id) where.category_id = f.category_id;
  if (f.account_id) where.account_id = f.account_id;
  if (f.search) where.description = { [Op.iLike]: `%${f.search.replace(/[%_]/g, '\\$&')}%` };

  if (f.status === 'overdue') Object.assign(where, overdueCondition());
  else if (f.status) where.status = f.status;

  if (f.start_date || f.end_date) {
    const field = f.date_field === 'due_date'
      ? fn('COALESCE', col('Transaction.due_date'), col('Transaction.competence_date'))
      : col(`Transaction.${f.date_field || 'competence_date'}`);
    if (f.start_date) and.push(sqlWhere(field, { [Op.gte]: f.start_date }));
    if (f.end_date) and.push(sqlWhere(field, { [Op.lte]: f.end_date }));
  }
  if (and.length) where[Op.and] = [...(where[Op.and] || []), ...and];
  return where;
}

const SORTS = {
  date_desc: [['competence_date', 'DESC'], ['id', 'DESC']],
  date_asc: [['competence_date', 'ASC'], ['id', 'ASC']],
  amount_desc: [['amount', 'DESC'], ['id', 'DESC']],
  amount_asc: [['amount', 'ASC'], ['id', 'ASC']],
};

async function list(userId, f) {
  const where = buildWhere(userId, f);
  const [{ rows, count }, totals] = await Promise.all([
    Transaction.findAndCountAll({
      where,
      include: INCLUDE,
      order: SORTS[f.sort] || SORTS.date_desc,
      limit: f.limit,
      offset: (f.page - 1) * f.limit,
    }),
    Transaction.findAll({
      where: { ...where, ...(f.status ? {} : { status: { [Op.ne]: 'cancelled' } }) },
      attributes: ['type', [fn('SUM', col('amount')), 'total']],
      group: ['type'],
      raw: true,
    }),
  ]);
  const sum = (type) => toCents(totals.find((t) => t.type === type)?.total || 0);
  return {
    data: rows.map(serializeTransaction),
    meta: {
      page: f.page,
      limit: f.limit,
      total: count,
      pages: Math.ceil(count / f.limit),
      totals: { income: centsToNumber(sum('income')), expense: centsToNumber(sum('expense')) },
    },
  };
}

async function findOwnedTx(userId, id, options = {}) {
  const tx = await Transaction.findOne({ where: { id, user_id: userId }, ...options });
  if (!tx) throw AppError.notFound('Lançamento não encontrado.');
  return tx;
}

async function get(userId, id) {
  const tx = await findOwnedTx(userId, id, { include: [...INCLUDE, { model: FinancialMovement, as: 'movements' }] });
  return serializeTransaction(tx);
}

/**
 * Efetiva um lançamento: muda o status e cria a movimentação financeira na conta (RN028/RN029/RN035).
 * O índice único (transaction_id, kind) garante que nunca haverá duas movimentações de origem (RN039).
 */
async function settleWithin(tx, paymentDate, transaction) {
  await accountService.assertUsable(tx.user_id, tx.account_id, transaction);
  tx.status = SETTLED_STATUS[tx.type];
  tx.payment_date = paymentDate || today();
  await tx.save({ transaction });
  await FinancialMovement.create({
    user_id: tx.user_id,
    account_id: tx.account_id,
    transaction_id: tx.id,
    type: MOVEMENT_TYPE[tx.type],
    kind: 'origin',
    amount: tx.amount,
    movement_date: tx.payment_date,
    description: tx.description,
  }, { transaction });
}

async function create(userId, data) {
  const { status, payment_date: paymentDate, amount, ...rest } = data;
  if (status !== 'pending' && status !== SETTLED_STATUS[data.type]) {
    throw AppError.badRequest(data.type === 'income' ? 'Receitas podem ser "pendente" ou "recebida".' : 'Despesas podem ser "pendente" ou "paga".');
  }

  const id = await sequelize.transaction(async (transaction) => {
    await accountService.assertUsable(userId, data.account_id, transaction);
    await categoryService.assertUsable(userId, data.category_id, data.type, transaction);
    const tx = await Transaction.create({
      ...rest,
      user_id: userId,
      amount: centsToDecimal(amount),
      due_date: data.due_date || null,
      status: 'pending',
    }, { transaction });
    if (status !== 'pending') await settleWithin(tx, paymentDate, transaction);
    return tx.id;
  });
  return get(userId, id);
}

/**
 * Pendente: tudo pode ser editado. Efetivado: apenas campos que não alteram o saldo
 * (para mudar valor/conta é preciso cancelar e lançar novamente). Cancelado: imutável.
 */
async function update(userId, id, data) {
  await sequelize.transaction(async (transaction) => {
    const tx = await findOwnedTx(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (tx.status === 'cancelled') throw AppError.conflict('Lançamentos cancelados não podem ser editados.');

    const patch = { ...data };
    if (tx.status !== 'pending') {
      const blocked = ['amount', 'account_id'].filter((k) => k in patch
        && String(k === 'amount' ? toCents(tx.amount) : tx[k]) !== String(patch[k]));
      if (blocked.length) {
        throw AppError.conflict('Valor e conta de um lançamento efetivado não podem ser alterados. Cancele e lance novamente.');
      }
      delete patch.amount;
      delete patch.account_id;
    }
    if (patch.account_id) await accountService.assertUsable(userId, patch.account_id, transaction);
    if (patch.category_id && patch.category_id !== tx.category_id) {
      await categoryService.assertUsable(userId, patch.category_id, tx.type, transaction);
    }
    if (patch.amount !== undefined) patch.amount = centsToDecimal(patch.amount);
    await tx.update(patch, { transaction });
  });
  return get(userId, id);
}

/** PATCH /pay e /receive */
async function settle(userId, id, expectedType, { payment_date: paymentDate }) {
  await sequelize.transaction(async (transaction) => {
    // Lock pessimista: duas requisições simultâneas não conseguem pagar o mesmo lançamento (RN039)
    const tx = await findOwnedTx(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (tx.type !== expectedType) {
      throw AppError.badRequest(expectedType === 'expense' ? 'Apenas despesas podem ser pagas.' : 'Apenas receitas podem ser recebidas.');
    }
    if (tx.status === 'cancelled') throw AppError.conflict('Lançamento cancelado.');
    if (tx.status !== 'pending') {
      throw AppError.conflict(expectedType === 'expense' ? 'Esta despesa já foi paga.' : 'Esta receita já foi recebida.');
    }
    await settleWithin(tx, paymentDate, transaction);
  });
  return get(userId, id);
}

/**
 * Pendente: exclui (ou cancela, se mode=cancel).
 * Efetivado: cancela e estorna a movimentação (RN030/RN038), preservando o histórico.
 */
async function remove(userId, id, { mode } = {}) {
  return sequelize.transaction(async (transaction) => {
    const tx = await findOwnedTx(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (tx.status === 'cancelled') throw AppError.conflict('Lançamento já cancelado.');

    if (tx.status === 'pending') {
      if (mode === 'cancel') {
        await tx.update({ status: 'cancelled' }, { transaction });
        return { action: 'cancelled', message: 'Lançamento cancelado.' };
      }
      await tx.destroy({ transaction });
      return { action: 'deleted', message: 'Lançamento excluído.' };
    }

    const origin = await FinancialMovement.findOne({ where: { transaction_id: tx.id, kind: 'origin' }, transaction });
    if (origin) {
      await FinancialMovement.create({
        user_id: tx.user_id,
        account_id: origin.account_id,
        transaction_id: tx.id,
        type: origin.type === 'in' ? 'out' : 'in',
        kind: 'reversal',
        amount: origin.amount,
        movement_date: today(),
        description: `Estorno: ${tx.description}`,
      }, { transaction });
    }
    await tx.update({ status: 'cancelled' }, { transaction });
    return { action: 'cancelled', message: 'Lançamento cancelado e valor estornado na conta.' };
  });
}

module.exports = { list, get, create, update, settle, remove, buildWhere, overdueCondition, INCLUDE };

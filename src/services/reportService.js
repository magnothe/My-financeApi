const { QueryTypes, Op } = require('sequelize');
const { Transaction, Account, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { toCents, centsToNumber } = require('../utils/money');
const { monthRange, currentPeriod, previousDay } = require('../utils/date');
const { serializeTransaction } = require('../utils/serialize');
const { toCsv } = require('../utils/csv');
const { buildWhere, INCLUDE } = require('./transactionService');
const accountService = require('./accountService');
const goalService = require('./goalService');

const STATUS_LABEL = { pending: 'Pendente', paid: 'Paga', received: 'Recebida', cancelled: 'Cancelada', overdue: 'Vencida' };
const TYPE_LABEL = { income: 'Receita', expense: 'Despesa' };

/** Período padrão: mês atual. */
function resolveRange(f) {
  const now = currentPeriod();
  const def = monthRange(now.year, now.month);
  const start = f.start_date || def.start;
  const end = f.end_date || def.end;
  if (start > end) throw AppError.badRequest('A data inicial deve ser anterior à data final.');
  return { start, end };
}

/**
 * RN075-RN077: relatório de receitas ou despesas com filtros combinados.
 * "Realizado" = recebido/pago; "Previsto" = pendente. Cancelados não entram.
 */
async function transactionsReport(userId, type, f) {
  const { start, end } = resolveRange(f);
  const where = buildWhere(userId, { ...f, type, start_date: start, end_date: end, date_field: 'competence_date' });
  if (!f.status) where.status = { [Op.ne]: 'cancelled' };

  const rows = await Transaction.findAll({ where, include: INCLUDE, order: [['competence_date', 'ASC'], ['id', 'ASC']] });
  const items = rows.map(serializeTransaction);
  const settled = type === 'income' ? 'received' : 'paid';

  let total = 0; let realized = 0; let forecast = 0; let overdue = 0;
  const byCategory = new Map();
  const byMonth = new Map();
  for (const tx of rows) {
    const cents = toCents(tx.amount);
    total += cents;
    if (tx.status === settled) realized += cents; else forecast += cents;
    if (tx.effectiveStatus === 'overdue') overdue += cents;

    const cat = byCategory.get(tx.category_id) || { category_id: tx.category_id, name: tx.category?.name, color: tx.category?.color, total: 0, realized: 0 };
    cat.total += cents;
    if (tx.status === settled) cat.realized += cents;
    byCategory.set(tx.category_id, cat);

    const ym = tx.competence_date.slice(0, 7);
    const mon = byMonth.get(ym) || { month: ym, total: 0, realized: 0 };
    mon.total += cents;
    if (tx.status === settled) mon.realized += cents;
    byMonth.set(ym, mon);
  }

  const toMoney = (o) => ({ ...o, total: centsToNumber(o.total), realized: centsToNumber(o.realized), forecast: centsToNumber(o.total - o.realized) });
  return {
    filters: { ...f, start_date: start, end_date: end },
    totals: { total: centsToNumber(total), realized: centsToNumber(realized), forecast: centsToNumber(forecast), overdue: centsToNumber(overdue), count: rows.length },
    by_category: [...byCategory.values()].sort((a, b) => b.total - a.total).map((c) => ({ ...toMoney(c), percent: total ? Math.round((c.total / total) * 10000) / 100 : 0 })),
    by_month: [...byMonth.values()].map(toMoney),
    top: [...items].sort((a, b) => b.amount - a.amount).slice(0, 10),
    items,
  };
}

/** Relatório de fluxo de caixa: saldo inicial, entradas, saídas e saldo final (somente realizados). */
async function cashFlow(userId, f) {
  const { start, end } = resolveRange(f);
  let initialCents;
  if (f.account_id) {
    const account = await Account.findOne({ where: { id: f.account_id, user_id: userId } });
    if (!account) throw AppError.notFound('Conta não encontrada.');
    const net = (await accountService.movementTotals(userId, { accountId: account.id, until: previousDay(start) })).get(account.id) || 0;
    initialCents = toCents(account.initial_balance) + net;
  } else {
    initialCents = await accountService.totalBalanceCents(userId, previousDay(start));
  }

  // Sem filtro de conta, transferências se anulam e não são entradas/saídas reais (RN062)
  const transferFilter = f.account_id ? '' : 'AND transfer_id IS NULL';
  const rows = await sequelize.query(
    `SELECT movement_date AS date,
            COALESCE(SUM(amount) FILTER (WHERE type = 'in'), 0)  AS inflow,
            COALESCE(SUM(amount) FILTER (WHERE type = 'out'), 0) AS outflow
       FROM financial_movements
      WHERE user_id = :userId AND movement_date BETWEEN :start AND :end
            ${f.account_id ? 'AND account_id = :accountId' : ''} ${transferFilter}
      GROUP BY movement_date ORDER BY movement_date`,
    { replacements: { userId, start, end, accountId: f.account_id }, type: QueryTypes.SELECT },
  );

  let running = initialCents; let inflow = 0; let outflow = 0;
  const daily = rows.map((r) => {
    const i = toCents(r.inflow); const o = toCents(r.outflow);
    inflow += i; outflow += o; running += i - o;
    return { date: r.date, inflow: centsToNumber(i), outflow: centsToNumber(o), balance: centsToNumber(running) };
  });

  return {
    filters: { ...f, start_date: start, end_date: end },
    initial_balance: centsToNumber(initialCents),
    inflow: centsToNumber(inflow),
    outflow: centsToNumber(outflow),
    final_balance: centsToNumber(initialCents + inflow - outflow),
    daily,
  };
}

async function goals(userId) {
  const all = await goalService.list(userId, { status: 'all' });
  return {
    in_progress: all.filter((g) => g.status === 'active'),
    completed: all.filter((g) => g.status === 'completed'),
    archived: all.filter((g) => g.status === 'archived'),
    totals: {
      target: all.reduce((s, g) => s + toCents(g.target_amount), 0) / 100,
      accumulated: all.reduce((s, g) => s + toCents(g.accumulated_amount), 0) / 100,
    },
  };
}

/** RN078: a exportação respeita exatamente os mesmos filtros. */
async function exportCsv(userId, f) {
  const types = f.type === 'all' ? ['income', 'expense'] : [f.type];
  const reports = await Promise.all(types.map((t) => transactionsReport(userId, t, f)));
  const items = reports.flatMap((r) => r.items).sort((a, b) => a.competence_date.localeCompare(b.competence_date));
  const fmt = (n) => n.toFixed(2).replace('.', ',');
  const csv = toCsv([
    { label: 'Data competência', value: 'competence_date' },
    { label: 'Vencimento', value: 'due_date' },
    { label: 'Pagamento/Recebimento', value: 'payment_date' },
    { label: 'Tipo', value: (r) => TYPE_LABEL[r.type] },
    { label: 'Descrição', value: 'description' },
    { label: 'Categoria', value: (r) => r.category?.name },
    { label: 'Conta', value: (r) => r.account?.name },
    { label: 'Status', value: (r) => STATUS_LABEL[r.effective_status] },
    { label: 'Valor', value: (r) => (r.type === 'expense' ? '-' : '') + fmt(r.amount) },
  ], items);
  const { start, end } = resolveRange(f);
  return { csv, filename: `myfinance_${f.type}_${start}_${end}.csv` };
}

module.exports = { transactionsReport, cashFlow, goals, exportCsv };

const { QueryTypes, Op, fn, col } = require('sequelize');
const { Transaction, sequelize } = require('../models');
const { toCents, centsToNumber } = require('../utils/money');
const { monthRange, lastMonths, currentPeriod, monthKey, today, previousDay } = require('../utils/date');
const { serializeTransaction } = require('../utils/serialize');
const accountService = require('./accountService');
const budgetService = require('./budgetService');
const goalService = require('./goalService');
const creditCardService = require('./creditCardService');
const recurrenceService = require('./recurrenceService');
const { INCLUDE } = require('./transactionService');

const resolvePeriod = ({ month, year } = {}) => {
  const now = currentPeriod();
  return { month: month || now.month, year: year || now.year };
};

/** RN008-RN012: indicadores do mês selecionado, exclusivamente do usuário autenticado. */
async function summary(userId, query) {
  const period = resolvePeriod(query);
  const { start, end } = monthRange(period.year, period.month);
  await recurrenceService.generateDue(userId); // garante recorrências em dia mesmo sem o job
  // Receitas vêm de transactions; despesas da VIEW expense_entries (lançamentos + parcelas de cartão)
  const [row] = await sequelize.query(
    `SELECT i.*, e.*, (i.income_count + e.expense_count) AS transactions_count FROM
      (SELECT
         COALESCE(SUM(amount) FILTER (WHERE status <> 'cancelled' AND competence_date BETWEEN :start AND :end), 0) AS income_forecast,
         COALESCE(SUM(amount) FILTER (WHERE status = 'received' AND payment_date BETWEEN :start AND :end), 0) AS income_received,
         COALESCE(SUM(amount) FILTER (WHERE status = 'pending'  AND competence_date BETWEEN :start AND :end), 0) AS income_pending,
         COUNT(*) FILTER (WHERE status <> 'cancelled' AND competence_date BETWEEN :start AND :end) AS income_count
       FROM transactions WHERE user_id = :userId AND type = 'income') i,
      (SELECT
         COALESCE(SUM(amount) FILTER (WHERE status <> 'cancelled' AND competence_date BETWEEN :start AND :end), 0) AS expense_forecast,
         COALESCE(SUM(amount) FILTER (WHERE status = 'paid'    AND payment_date BETWEEN :start AND :end), 0) AS expense_paid,
         COALESCE(SUM(amount) FILTER (WHERE status = 'pending' AND competence_date BETWEEN :start AND :end), 0) AS expense_pending,
         COALESCE(SUM(amount) FILTER (WHERE status = 'pending' AND source = 'transaction' AND COALESCE(due_date, competence_date) < :today), 0) AS expense_overdue,
         COALESCE(SUM(amount) FILTER (WHERE status = 'pending' AND source = 'card' AND competence_date BETWEEN :start AND :end), 0) AS card_pending,
         COUNT(*) FILTER (WHERE status <> 'cancelled' AND competence_date BETWEEN :start AND :end) AS expense_count
       FROM expense_entries WHERE user_id = :userId) e`,
    { replacements: { userId, start, end, today: today() }, type: QueryTypes.SELECT },
  );

  const c = (k) => toCents(row[k]);
  const balanceCents = await accountService.totalBalanceCents(userId);
  return {
    period,
    total_balance: centsToNumber(balanceCents),
    income: { forecast: centsToNumber(c('income_forecast')), received: centsToNumber(c('income_received')), pending: centsToNumber(c('income_pending')) },
    expense: {
      forecast: centsToNumber(c('expense_forecast')),
      paid: centsToNumber(c('expense_paid')),
      pending: centsToNumber(c('expense_pending')),
      overdue: centsToNumber(c('expense_overdue')),
      card_pending: centsToNumber(c('card_pending')),
    },
    // RN010: resultado = receitas recebidas - despesas pagas no período
    result: centsToNumber(c('income_received') - c('expense_paid')),
    transactions_count: Number(row.transactions_count),
  };
}

/** Receitas x despesas realizadas nos últimos N meses (gráficos 1 e 4). */
async function monthlyComparison(userId, query) {
  const period = resolvePeriod(query);
  const months = lastMonths(period, query.months || 6);
  const { start } = monthRange(months[0].year, months[0].month);
  const { end } = monthRange(period.year, period.month);
  const rows = await sequelize.query(
    `SELECT to_char(payment_date, 'YYYY-MM') AS ym, 'income' AS type, SUM(amount) AS total
       FROM transactions
      WHERE user_id = :userId AND type = 'income' AND status = 'received' AND payment_date BETWEEN :start AND :end
      GROUP BY 1
     UNION ALL
     SELECT to_char(payment_date, 'YYYY-MM'), 'expense', SUM(amount)
       FROM expense_entries
      WHERE user_id = :userId AND status = 'paid' AND payment_date BETWEEN :start AND :end
      GROUP BY 1`,
    { replacements: { userId, start, end }, type: QueryTypes.SELECT },
  );
  return months.map((m) => {
    const key = monthKey(m);
    const get = (type) => toCents(rows.find((r) => r.ym === key && r.type === type)?.total || 0);
    return { month: key, income: centsToNumber(get('income')), expense: centsToNumber(get('expense')), result: centsToNumber(get('income') - get('expense')) };
  });
}

/** Gráfico 2: despesas pagas no mês agrupadas por categoria. */
async function expensesByCategory(userId, query) {
  const period = resolvePeriod(query);
  const { start, end } = monthRange(period.year, period.month);
  const rows = await sequelize.query(
    `SELECT c.id, c.name, c.color, c.icon, SUM(t.amount) AS total
       FROM expense_entries t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = :userId AND t.status = 'paid'
        AND t.payment_date BETWEEN :start AND :end
      GROUP BY c.id ORDER BY total DESC`,
    { replacements: { userId, start, end }, type: QueryTypes.SELECT },
  );
  const totalCents = rows.reduce((s, r) => s + toCents(r.total), 0);
  return rows.map((r) => ({
    category_id: r.id, name: r.name, color: r.color, icon: r.icon,
    total: centsToNumber(toCents(r.total)),
    percent: totalCents ? Math.round((toCents(r.total) / totalCents) * 10000) / 100 : 0,
  }));
}

/** Gráfico 3: evolução do saldo consolidado ao fim de cada mês. */
async function cashFlow(userId, query) {
  const period = resolvePeriod(query);
  const months = lastMonths(period, query.months || 6);
  const { start } = monthRange(months[0].year, months[0].month);
  const { end } = monthRange(period.year, period.month);

  const openingCents = await accountService.totalBalanceCents(userId, previousDay(start));
  const rows = await sequelize.query(
    `SELECT to_char(movement_date, 'YYYY-MM') AS ym,
            COALESCE(SUM(amount) FILTER (WHERE type = 'in'  AND transfer_id IS NULL), 0) AS inflow,
            COALESCE(SUM(amount) FILTER (WHERE type = 'out' AND transfer_id IS NULL), 0) AS outflow
       FROM financial_movements
      WHERE user_id = :userId AND movement_date BETWEEN :start AND :end
      GROUP BY 1`,
    { replacements: { userId, start, end }, type: QueryTypes.SELECT },
  );

  let running = openingCents;
  return months.map((m) => {
    const r = rows.find((x) => x.ym === monthKey(m));
    const inflow = toCents(r?.inflow || 0);
    const outflow = toCents(r?.outflow || 0);
    running += inflow - outflow; // transferências se anulam no consolidado
    return { month: monthKey(m), inflow: centsToNumber(inflow), outflow: centsToNumber(outflow), balance: centsToNumber(running) };
  });
}

async function recentTransactions(userId, { limit = 8 } = {}) {
  const rows = await Transaction.findAll({
    include: INCLUDE,
    // Mais recentes pela data do fato (pagamento ou competência), com desempate pela edição
    order: [[fn('COALESCE', col('Transaction.payment_date'), col('Transaction.competence_date')), 'DESC'], ['updated_at', 'DESC'], ['id', 'DESC']],
    where: { user_id: userId, [Op.or]: [{ status: { [Op.ne]: 'pending' } }, { competence_date: { [Op.lte]: today() } }] },
    limit,
  });
  return rows.map(serializeTransaction);
}

/** Próximas contas a vencer (inclui vencidas primeiro). */
async function upcoming(userId, { limit = 6 } = {}) {
  const dueExpr = fn('COALESCE', col('Transaction.due_date'), col('Transaction.competence_date'));
  const rows = await Transaction.findAll({
    where: { user_id: userId, type: 'expense', status: 'pending' },
    include: INCLUDE,
    order: [[dueExpr, 'ASC']],
    limit,
  });
  return rows.map(serializeTransaction);
}

async function overview(userId, query) {
  const period = resolvePeriod(query);
  const [budget, goals, invoices] = await Promise.all([
    budgetService.findByPeriod(userId, period),
    goalService.list(userId, { status: 'active' }),
    creditCardService.listAllInvoices(userId, {}),
  ]);
  return {
    budget_alerts: budget ? budget.items.filter((i) => i.alert !== 'ok') : [],
    goals: goals.slice(0, 4),
    // Faturas fechadas/vencidas aguardando pagamento
    invoices_to_pay: invoices.filter((i) => ['closed', 'overdue'].includes(i.effective_status) && i.total_amount > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date)),
  };
}

module.exports = { summary, monthlyComparison, expensesByCategory, cashFlow, recentTransactions, upcoming, overview, resolvePeriod };

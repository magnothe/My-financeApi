const { QueryTypes } = require('sequelize');
const { Budget, BudgetCategory, Category, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { toCents, centsToDecimal, centsToNumber, percent } = require('../utils/money');
const { monthRange } = require('../utils/date');
const { serialize } = require('../utils/serialize');
const categoryService = require('./categoryService');

const ITEM_INCLUDE = [{ model: BudgetCategory, as: 'items', include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'color', 'icon', 'type'] }] }];

async function findBudget(userId, id, options = {}) {
  const budget = await Budget.findOne({ where: { id, user_id: userId }, ...options });
  if (!budget) throw AppError.notFound('Orçamento não encontrado.');
  return budget;
}

async function list(userId) {
  const budgets = await Budget.findAll({ where: { user_id: userId }, include: ITEM_INCLUDE, order: [['year', 'DESC'], ['month', 'DESC']] });
  return Promise.all(budgets.map((b) => progressFor(userId, b)));
}

async function get(userId, id) {
  return serialize(await findBudget(userId, id, { include: ITEM_INCLUDE }));
}

async function saveItems(userId, budgetId, items, transaction) {
  for (const item of items) {
    await categoryService.assertUsable(userId, item.category_id, 'expense', transaction);
  }
  await BudgetCategory.destroy({ where: { budget_id: budgetId }, transaction });
  await BudgetCategory.bulkCreate(items.map((i) => ({
    budget_id: budgetId,
    category_id: i.category_id,
    limit_amount: centsToDecimal(i.limit_amount),
  })), { transaction });
}

async function create(userId, { month, year, items }) {
  const exists = await Budget.findOne({ where: { user_id: userId, month, year } });
  if (exists) throw AppError.conflict('Já existe um orçamento para este mês. Edite o existente.');
  const id = await sequelize.transaction(async (transaction) => {
    const budget = await Budget.create({ user_id: userId, month, year, status: 'active' }, { transaction });
    await saveItems(userId, budget.id, items, transaction);
    return budget.id;
  });
  return progress(userId, id);
}

async function update(userId, id, { items, status }) {
  await sequelize.transaction(async (transaction) => {
    const budget = await findBudget(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (status) await budget.update({ status }, { transaction });
    if (items) await saveItems(userId, budget.id, items, transaction);
  });
  return progress(userId, id);
}

async function remove(userId, id) {
  const budget = await findBudget(userId, id);
  await budget.destroy();
  return { message: 'Orçamento excluído.' };
}

/** RN071: realizado = somente despesas PAGAS no mês. RN072/RN073: alertas de 80% e estouro. */
async function progressFor(userId, budget) {
  const { start, end } = monthRange(budget.year, budget.month);
  const rows = await sequelize.query(
    `SELECT category_id, SUM(amount) AS spent FROM transactions
      WHERE user_id = :userId AND type = 'expense' AND status = 'paid'
        AND payment_date BETWEEN :start AND :end
      GROUP BY category_id`,
    { replacements: { userId, start, end }, type: QueryTypes.SELECT },
  );
  const spentMap = new Map(rows.map((r) => [r.category_id, toCents(r.spent)]));

  let totalLimit = 0;
  let totalSpent = 0;
  const items = (budget.items || []).map((item) => {
    const limit = toCents(item.limit_amount);
    const spent = spentMap.get(item.category_id) || 0;
    totalLimit += limit;
    totalSpent += spent;
    const pct = percent(spent, limit);
    return {
      id: item.id,
      category_id: item.category_id,
      category: item.category ? serialize(item.category) : null,
      limit_amount: centsToNumber(limit),
      spent: centsToNumber(spent),
      remaining: centsToNumber(limit - spent),
      percent: pct,
      alert: pct > 100 ? 'exceeded' : pct >= 80 ? 'warning' : 'ok',
    };
  }).sort((a, b) => b.percent - a.percent);

  return {
    id: budget.id,
    month: budget.month,
    year: budget.year,
    status: budget.status,
    total_limit: centsToNumber(totalLimit),
    total_spent: centsToNumber(totalSpent),
    total_remaining: centsToNumber(totalLimit - totalSpent),
    percent: percent(totalSpent, totalLimit),
    items,
  };
}

async function progress(userId, id) {
  const budget = await findBudget(userId, id, { include: ITEM_INCLUDE });
  return progressFor(userId, budget);
}

async function findByPeriod(userId, { month, year }) {
  const budget = await Budget.findOne({ where: { user_id: userId, month, year }, include: ITEM_INCLUDE });
  return budget ? progressFor(userId, budget) : null;
}

module.exports = { list, get, create, update, remove, progress, findByPeriod };

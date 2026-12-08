const { QueryTypes } = require('sequelize');
const { FinancialGoal, GoalContribution, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { toCents, centsToDecimal, centsToNumber, percent } = require('../utils/money');
const { today } = require('../utils/date');
const { serialize } = require('../utils/serialize');

async function accumulatedMap(goalIds, transaction) {
  if (!goalIds.length) return new Map();
  const rows = await sequelize.query(
    `SELECT goal_id, COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount ELSE -amount END), 0) AS total
       FROM goal_contributions WHERE goal_id IN (:goalIds) GROUP BY goal_id`,
    { replacements: { goalIds }, type: QueryTypes.SELECT, transaction },
  );
  return new Map(rows.map((r) => [r.goal_id, toCents(r.total)]));
}

/** RN064/RN065: progresso calculado automaticamente; o visual é limitado a 100%. */
function withProgress(goal, accumulatedCents) {
  const targetCents = toCents(goal.target_amount);
  const pct = percent(accumulatedCents, targetCents);
  return {
    ...serialize(goal),
    accumulated_amount: centsToNumber(accumulatedCents),
    remaining_amount: centsToNumber(Math.max(targetCents - accumulatedCents, 0)),
    progress: pct,
    progress_display: Math.min(pct, 100),
  };
}

async function list(userId, { status }) {
  const where = { user_id: userId };
  if (status !== 'all') where.status = status;
  const goals = await FinancialGoal.findAll({ where, order: [['status', 'ASC'], ['deadline', 'ASC NULLS LAST'], ['id', 'DESC']] });
  const acc = await accumulatedMap(goals.map((g) => g.id));
  return goals.map((g) => withProgress(g, acc.get(g.id) || 0));
}

async function findGoal(userId, id, options = {}) {
  const goal = await FinancialGoal.findOne({ where: { id, user_id: userId }, ...options });
  if (!goal) throw AppError.notFound('Meta não encontrada.');
  return goal;
}

async function get(userId, id) {
  const goal = await findGoal(userId, id);
  const acc = await accumulatedMap([goal.id]);
  return withProgress(goal, acc.get(goal.id) || 0);
}

async function create(userId, data) {
  const goal = await FinancialGoal.create({
    ...data,
    user_id: userId,
    target_amount: centsToDecimal(data.target_amount),
    start_date: data.start_date || today(),
    status: 'active',
  });
  return get(userId, goal.id);
}

/** RN067: meta atingida vira "concluída"; se voltar a ficar abaixo do alvo, volta a "ativa". */
async function syncStatus(goal, transaction) {
  if (goal.status === 'archived') return;
  const acc = (await accumulatedMap([goal.id], transaction)).get(goal.id) || 0;
  const next = acc >= toCents(goal.target_amount) ? 'completed' : 'active';
  if (goal.status !== next) await goal.update({ status: next }, { transaction });
}

async function update(userId, id, data) {
  await sequelize.transaction(async (transaction) => {
    const goal = await findGoal(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    const patch = { ...data };
    if (patch.target_amount !== undefined) patch.target_amount = centsToDecimal(patch.target_amount);
    if (patch.status === 'active' && goal.status === 'archived') patch.status = 'active';
    await goal.update(patch, { transaction });
    await syncStatus(goal, transaction);
  });
  return get(userId, id);
}

async function archive(userId, id) {
  const goal = await findGoal(userId, id);
  await goal.update({ status: 'archived' });
  return get(userId, id);
}

/** RN066/RN068: aportes e retiradas com histórico próprio. */
async function addContribution(userId, id, data) {
  await sequelize.transaction(async (transaction) => {
    const goal = await findGoal(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (goal.status === 'archived') throw AppError.conflict('Metas arquivadas não recebem movimentações.');
    if (data.type === 'withdraw') {
      const acc = (await accumulatedMap([goal.id], transaction)).get(goal.id) || 0;
      if (data.amount > acc) throw AppError.badRequest('A retirada não pode ser maior que o valor acumulado.');
    }
    await GoalContribution.create({
      goal_id: goal.id,
      type: data.type,
      amount: centsToDecimal(data.amount),
      movement_date: data.movement_date || today(),
      description: data.description,
    }, { transaction });
    await syncStatus(goal, transaction);
  });
  return get(userId, id);
}

async function history(userId, id) {
  const goal = await findGoal(userId, id);
  const rows = await GoalContribution.findAll({ where: { goal_id: goal.id }, order: [['movement_date', 'DESC'], ['id', 'DESC']] });
  return serialize(rows);
}

module.exports = { list, get, create, update, archive, addContribution, history };

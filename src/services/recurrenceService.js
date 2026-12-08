const { Op } = require('sequelize');
const { RecurringExpense, Transaction, Account, Category, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { centsToDecimal } = require('../utils/money');
const { today } = require('../utils/date');
const { firstOccurrence, nextOccurrence, upcomingOccurrences } = require('../utils/schedule');
const { serialize } = require('../utils/serialize');
const accountService = require('./accountService');
const categoryService = require('./categoryService');

/** Gera lançamentos com antecedência para que apareçam em "próximos vencimentos". */
const HORIZON_DAYS = 30;

function horizon() {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + HORIZON_DAYS);
  return d.toISOString().slice(0, 10);
}

const INCLUDE = [
  { model: Account, as: 'account', attributes: ['id', 'name'] },
  { model: Category, as: 'category', attributes: ['id', 'name', 'color', 'icon'] },
];

const withUpcoming = (r) => ({
  ...serialize(r),
  upcoming: r.status === 'active' ? upcomingOccurrences(r, 6) : [],
});

async function findRecurrence(userId, id, options = {}) {
  const rec = await RecurringExpense.findOne({ where: { id, user_id: userId }, ...options });
  if (!rec) throw AppError.notFound('Recorrência não encontrada.');
  return rec;
}

/**
 * RN040/RN041: gera as ocorrências vencidas até o horizonte.
 * Lock na recorrência + índice único (recurrence_id, competence_date) => nunca duplica.
 */
async function generateFor(recurrenceId, until = horizon()) {
  return sequelize.transaction(async (transaction) => {
    const rec = await RecurringExpense.findByPk(recurrenceId, { lock: transaction.LOCK.UPDATE, transaction });
    if (!rec || rec.status !== 'active' || !rec.next_occurrence) return 0;

    let created = 0;
    let current = rec.next_occurrence;
    while (current <= until && (!rec.end_date || current <= rec.end_date)) {
      const [, wasCreated] = await Transaction.findOrCreate({
        where: { recurrence_id: rec.id, competence_date: current },
        defaults: {
          user_id: rec.user_id,
          account_id: rec.account_id,
          category_id: rec.category_id,
          type: 'expense',
          description: rec.description,
          amount: rec.amount,
          due_date: current,
          status: 'pending',
        },
        transaction,
      });
      if (wasCreated) created += 1;
      current = nextOccurrence(current, rec.frequency, rec.due_day);
    }

    const ended = rec.end_date && current > rec.end_date;
    await rec.update({ next_occurrence: ended ? null : current, status: ended ? 'ended' : rec.status }, { transaction });
    return created;
  });
}

/** Processa todas as recorrências ativas (job agendado) ou só as de um usuário. */
async function generateDue(userId) {
  const where = { status: 'active', next_occurrence: { [Op.lte]: horizon() } };
  if (userId) where.user_id = userId;
  const due = await RecurringExpense.findAll({ where, attributes: ['id'] });
  let total = 0;
  for (const r of due) total += await generateFor(r.id);
  return { processed: due.length, created: total };
}

async function list(userId, { status }) {
  await generateDue(userId);
  const where = { user_id: userId };
  if (status && status !== 'all') where.status = status;
  const rows = await RecurringExpense.findAll({ where, include: INCLUDE, order: [['status', 'ASC'], ['next_occurrence', 'ASC NULLS LAST']] });
  return rows.map(withUpcoming);
}

async function get(userId, id) {
  const rec = await findRecurrence(userId, id, { include: INCLUDE });
  const occurrences = await Transaction.findAll({
    where: { recurrence_id: rec.id },
    order: [['competence_date', 'DESC']],
    limit: 24,
    attributes: ['id', 'competence_date', 'amount', 'status', 'payment_date', 'due_date', 'type'],
  });
  return { ...withUpcoming(rec), history: occurrences.map((o) => ({ ...serialize(o), effective_status: o.effectiveStatus })) };
}

async function create(userId, data) {
  await accountService.assertUsable(userId, data.account_id);
  await categoryService.assertUsable(userId, data.category_id, 'expense');
  const dueDay = data.frequency === 'weekly' ? null : (data.due_day || Number(data.start_date.slice(8, 10)));
  const first = firstOccurrence(data.start_date, data.frequency, dueDay);
  const rec = await RecurringExpense.create({
    ...data,
    user_id: userId,
    amount: centsToDecimal(data.amount),
    due_day: dueDay,
    next_occurrence: data.end_date && first > data.end_date ? null : first,
    status: data.end_date && first > data.end_date ? 'ended' : 'active',
  });
  await generateFor(rec.id);
  return get(userId, rec.id);
}

/**
 * RN044: `apply_to` define o alcance da alteração:
 *  - "future": somente as próximas ocorrências (a gerar)
 *  - "future_and_pending": também as já geradas, ainda não pagas, de hoje em diante
 */
async function update(userId, id, { apply_to: applyTo = 'future', ...data }) {
  await sequelize.transaction(async (transaction) => {
    const rec = await findRecurrence(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (rec.status === 'ended') throw AppError.conflict('Recorrência encerrada não pode ser alterada.');
    if (data.account_id) await accountService.assertUsable(userId, data.account_id, transaction);
    if (data.category_id) await categoryService.assertUsable(userId, data.category_id, 'expense', transaction);

    const patch = { ...data };
    if (patch.amount !== undefined) patch.amount = centsToDecimal(patch.amount);
    if (patch.end_date && patch.end_date < rec.start_date) throw AppError.badRequest('A data final deve ser posterior à data inicial.');
    if (patch.due_day && rec.frequency !== 'weekly' && rec.next_occurrence) {
      // Recalcula a próxima ocorrência com o novo dia, a partir do mês da próxima
      patch.next_occurrence = firstOccurrence(`${rec.next_occurrence.slice(0, 8)}01`, rec.frequency, patch.due_day);
      if (patch.next_occurrence < today()) patch.next_occurrence = nextOccurrence(patch.next_occurrence, rec.frequency, patch.due_day);
    }
    await rec.update(patch, { transaction });

    if (applyTo === 'future_and_pending') {
      const txPatch = {};
      ['description', 'amount', 'account_id', 'category_id'].forEach((k) => { if (patch[k] !== undefined) txPatch[k] = patch[k]; });
      if (Object.keys(txPatch).length) {
        await Transaction.update(txPatch, {
          where: { recurrence_id: rec.id, status: 'pending', competence_date: { [Op.gte]: today() } },
          transaction,
        });
      }
    }
  });
  await generateFor(id);
  return get(userId, id);
}

/** RN043: pausar mantém todo o histórico; nada é gerado enquanto pausada. */
async function pause(userId, id) {
  const rec = await findRecurrence(userId, id);
  if (rec.status !== 'active') throw AppError.conflict('Apenas recorrências ativas podem ser pausadas.');
  await rec.update({ status: 'paused' });
  return get(userId, id);
}

/** Retomar não gera retroativamente o período pausado: continua da próxima data a partir de hoje. */
async function resume(userId, id) {
  const rec = await findRecurrence(userId, id);
  if (rec.status !== 'paused') throw AppError.conflict('Apenas recorrências pausadas podem ser retomadas.');
  let next = rec.next_occurrence || firstOccurrence(rec.start_date, rec.frequency, rec.due_day);
  while (next < today()) next = nextOccurrence(next, rec.frequency, rec.due_day);
  const ended = rec.end_date && next > rec.end_date;
  await rec.update({ status: ended ? 'ended' : 'active', next_occurrence: ended ? null : next });
  await generateFor(rec.id);
  return get(userId, id);
}

/** Encerra a recorrência; despesas futuras ainda pendentes geradas por ela são removidas. */
async function end(userId, id) {
  return sequelize.transaction(async (transaction) => {
    const rec = await findRecurrence(userId, id, { lock: transaction.LOCK.UPDATE, transaction });
    if (rec.status === 'ended') throw AppError.conflict('Recorrência já encerrada.');
    const removed = await Transaction.destroy({
      where: { recurrence_id: rec.id, status: 'pending', competence_date: { [Op.gt]: today() } },
      transaction,
    });
    const endDate = today() < rec.start_date ? rec.start_date : today();
    await rec.update({ status: 'ended', end_date: endDate, next_occurrence: null }, { transaction });
    return { action: 'ended', message: `Recorrência encerrada.${removed ? ` ${removed} lançamento(s) futuro(s) removido(s).` : ''}` };
  });
}

module.exports = { list, get, create, update, pause, resume, end, generateDue, generateFor };

const crypto = require('crypto');
const { Op } = require('sequelize');
const { Transfer, FinancialMovement, Account, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const { centsToDecimal } = require('../utils/money');
const { today } = require('../utils/date');
const { serialize } = require('../utils/serialize');
const accountService = require('./accountService');

const INCLUDE = [
  { model: Account, as: 'sourceAccount', attributes: ['id', 'name', 'type', 'institution', 'color'] },
  { model: Account, as: 'destinationAccount', attributes: ['id', 'name', 'type', 'institution', 'color'] },
];

const newReference = () => `${Date.now().toString().slice(-8)}${crypto.randomInt(1000, 9999)}`;

async function list(userId, f) {
  const where = { user_id: userId };
  if (f.status) where.status = f.status;
  if (f.account_id) where[Op.or] = [{ source_account_id: f.account_id }, { destination_account_id: f.account_id }];
  if (f.start_date || f.end_date) {
    where.transfer_date = {};
    if (f.start_date) where.transfer_date[Op.gte] = f.start_date;
    if (f.end_date) where.transfer_date[Op.lte] = f.end_date;
  }
  const { rows, count } = await Transfer.findAndCountAll({
    where,
    include: INCLUDE,
    order: [['transfer_date', 'DESC'], ['id', 'DESC']],
    limit: f.limit,
    offset: (f.page - 1) * f.limit,
  });
  return { data: serialize(rows), meta: { page: f.page, limit: f.limit, total: count, pages: Math.ceil(count / f.limit) } };
}

async function get(userId, id) {
  const transfer = await Transfer.findOne({ where: { id, user_id: userId }, include: INCLUDE });
  if (!transfer) throw AppError.notFound('Transferência não encontrada.');
  return serialize(transfer);
}

/**
 * RN060/RN061: saída na origem + entrada no destino na MESMA transação do banco.
 * Transferências não são lançamentos (transactions), logo nunca entram como receita/despesa (RN017/RN062).
 */
async function create(userId, data) {
  const id = await sequelize.transaction(async (transaction) => {
    const source = await accountService.assertUsable(userId, data.source_account_id, transaction);
    const destination = await accountService.assertUsable(userId, data.destination_account_id, transaction);
    const amount = centsToDecimal(data.amount);

    const transfer = await Transfer.create({
      ...data,
      user_id: userId,
      amount,
      reference: newReference(),
      status: 'completed',
    }, { transaction });

    const label = data.description || `Transferência de ${source.name} para ${destination.name}`;
    await FinancialMovement.bulkCreate([
      { user_id: userId, account_id: source.id, transfer_id: transfer.id, type: 'out', kind: 'origin', amount, movement_date: data.transfer_date, description: label },
      { user_id: userId, account_id: destination.id, transfer_id: transfer.id, type: 'in', kind: 'origin', amount, movement_date: data.transfer_date, description: label },
    ], { transaction });
    return transfer.id;
  });
  return get(userId, id);
}

/** Cancelamento estorna as duas pernas da transferência de forma atômica. */
async function cancel(userId, id) {
  await sequelize.transaction(async (transaction) => {
    const transfer = await Transfer.findOne({ where: { id, user_id: userId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!transfer) throw AppError.notFound('Transferência não encontrada.');
    if (transfer.status === 'cancelled') throw AppError.conflict('Transferência já cancelada.');

    const origins = await FinancialMovement.findAll({ where: { transfer_id: transfer.id, kind: 'origin' }, transaction });
    await FinancialMovement.bulkCreate(origins.map((m) => ({
      user_id: userId,
      account_id: m.account_id,
      transfer_id: transfer.id,
      type: m.type === 'in' ? 'out' : 'in',
      kind: 'reversal',
      amount: m.amount,
      movement_date: today(),
      description: `Estorno de transferência #${transfer.reference}`,
    })), { transaction });
    await transfer.update({ status: 'cancelled' }, { transaction });
  });
  return get(userId, id);
}

module.exports = { list, get, create, cancel };

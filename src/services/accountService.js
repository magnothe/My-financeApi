const { QueryTypes, Op } = require('sequelize');
const AppError = require('../utils/AppError');
const { Account, Transaction, FinancialMovement, Transfer, sequelize } = require('../models');
const { toCents, centsToDecimal, centsToNumber } = require('../utils/money');
const { serialize } = require('../utils/serialize');
const { findOwned } = require('./ownership');

/**
 * RN011/RN015: saldo = saldo inicial + entradas efetivadas - saídas efetivadas.
 * Só existem movimentos para lançamentos efetivados, então pendentes nunca entram (RN012/RN027/RN034).
 */
async function movementTotals(userId, { accountId, until } = {}) {
  const rows = await sequelize.query(
    `SELECT a.id AS account_id,
            COALESCE(SUM(CASE WHEN m.type = 'in' THEN m.amount ELSE -m.amount END), 0) AS net
       FROM accounts a
       LEFT JOIN financial_movements m
         ON m.account_id = a.id ${until ? 'AND m.movement_date <= :until' : ''}
      WHERE a.user_id = :userId ${accountId ? 'AND a.id = :accountId' : ''}
      GROUP BY a.id`,
    { replacements: { userId, accountId, until }, type: QueryTypes.SELECT },
  );
  return new Map(rows.map((r) => [r.account_id, toCents(r.net)]));
}

function withBalance(account, netMap) {
  const balanceCents = toCents(account.initial_balance) + (netMap.get(account.id) || 0);
  return { ...serialize(account), balance: centsToNumber(balanceCents), balance_cents: balanceCents };
}

async function list(userId, { status }) {
  const where = { user_id: userId };
  if (status !== 'all') where.status = status;
  const [accounts, netMap] = await Promise.all([
    Account.findAll({ where, order: [['status', 'ASC'], ['name', 'ASC']] }),
    movementTotals(userId),
  ]);
  const data = accounts.map((a) => withBalance(a, netMap));
  const totalCents = data.filter((a) => a.status === 'active').reduce((s, a) => s + a.balance_cents, 0);
  return { data: data.map(({ balance_cents, ...a }) => a), total_balance: centsToNumber(totalCents) };
}

/** Saldo consolidado de todas as contas do usuário (opcionalmente até uma data). */
async function totalBalanceCents(userId, until) {
  const [accounts, netMap] = await Promise.all([
    Account.findAll({ where: { user_id: userId }, attributes: ['id', 'initial_balance'] }),
    movementTotals(userId, { until }),
  ]);
  return accounts.reduce((sum, a) => sum + toCents(a.initial_balance) + (netMap.get(a.id) || 0), 0);
}

async function get(userId, id) {
  const account = await findOwned(Account, id, userId);
  const netMap = await movementTotals(userId, { accountId: account.id });
  const { balance_cents, ...data } = withBalance(account, netMap);
  return data;
}

async function balance(userId, id) {
  const account = await get(userId, id);
  return { account_id: account.id, initial_balance: account.initial_balance, balance: account.balance };
}

async function movements(userId, id, { page = 1, limit = 20 }) {
  const account = await findOwned(Account, id, userId);
  const { rows, count } = await FinancialMovement.findAndCountAll({
    where: { account_id: account.id, user_id: userId },
    include: [
      { model: Transaction, as: 'transaction', attributes: ['id', 'type', 'description', 'category_id'] },
      { model: Transfer, as: 'transfer', attributes: ['id', 'reference', 'source_account_id', 'destination_account_id'] },
    ],
    order: [['movement_date', 'DESC'], ['id', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  return { data: serialize(rows), meta: { page, limit, total: count } };
}

async function create(userId, data) {
  const account = await Account.create({ ...data, initial_balance: centsToDecimal(data.initial_balance), user_id: userId });
  return get(userId, account.id);
}

async function update(userId, id, data) {
  const account = await findOwned(Account, id, userId);
  const patch = { ...data };
  if (patch.initial_balance !== undefined) patch.initial_balance = centsToDecimal(patch.initial_balance);
  await account.update(patch);
  return get(userId, id);
}

/** RN016: conta com movimentações/lançamentos é apenas desativada; sem histórico pode ser excluída. */
async function remove(userId, id) {
  const account = await findOwned(Account, id, userId);
  const [movs, txs, transfers] = await Promise.all([
    FinancialMovement.count({ where: { account_id: account.id } }),
    Transaction.count({ where: { account_id: account.id } }),
    Transfer.count({ where: { [Op.or]: [{ source_account_id: account.id }, { destination_account_id: account.id }] } }),
  ]);
  if (movs + txs + transfers > 0) {
    await account.update({ status: 'inactive' });
    return { action: 'deactivated', message: 'A conta possui histórico e foi desativada.' };
  }
  await account.destroy();
  return { action: 'deleted', message: 'Conta excluída.' };
}

/** Valida que a conta pertence ao usuário e está ativa (para novos lançamentos). */
async function assertUsable(userId, accountId, transaction) {
  const account = await Account.findOne({ where: { id: accountId, user_id: userId }, transaction });
  if (!account) throw AppError.badRequest('Conta financeira inválida.', [{ field: 'account_id', message: 'Conta não encontrada' }]);
  if (account.status !== 'active') throw AppError.badRequest('A conta selecionada está desativada.', [{ field: 'account_id', message: 'Conta desativada' }]);
  return account;
}

module.exports = { list, get, balance, movements, create, update, remove, assertUsable, totalBalanceCents, movementTotals };

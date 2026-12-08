const { Op, QueryTypes } = require('sequelize');
const { User, Category, sequelize } = require('../models');
const AppError = require('../utils/AppError');
const categoryService = require('./categoryService');

const USER_ATTRS = ['id', 'name', 'email', 'phone', 'role', 'status', 'created_at'];

/** O administrador vê dados cadastrais e indicadores agregados — nunca lançamentos individuais. */
async function listUsers({ page, limit, search, status }) {
  const where = {};
  if (status) where.status = status;
  if (search) {
    const term = `%${search.replace(/[%_]/g, '\\$&')}%`;
    where[Op.or] = [{ name: { [Op.iLike]: term } }, { email: { [Op.iLike]: term } }];
  }
  const { rows, count } = await User.findAndCountAll({ where, attributes: USER_ATTRS, order: [['created_at', 'DESC']], limit, offset: (page - 1) * limit });
  return { data: rows, meta: { page, limit, total: count, pages: Math.ceil(count / limit) } };
}

async function getUser(id) {
  const user = await User.findByPk(id, { attributes: [...USER_ATTRS, 'birth_date', 'updated_at'] });
  if (!user) throw AppError.notFound('Usuário não encontrado.');
  const [usage] = await sequelize.query(
    `SELECT (SELECT COUNT(*) FROM accounts WHERE user_id = :id) AS accounts,
            (SELECT COUNT(*) FROM transactions WHERE user_id = :id) AS transactions,
            (SELECT MAX(created_at) FROM transactions WHERE user_id = :id) AS last_activity`,
    { replacements: { id }, type: QueryTypes.SELECT },
  );
  return { ...user.toJSON(), usage: { accounts: Number(usage.accounts), transactions: Number(usage.transactions), last_activity: usage.last_activity } };
}

async function updateUserStatus(adminId, id, status) {
  if (adminId === id) throw AppError.badRequest('Você não pode alterar o status da sua própria conta.');
  const user = await User.findByPk(id, { attributes: USER_ATTRS });
  if (!user) throw AppError.notFound('Usuário não encontrado.');
  await user.update({ status });
  return user;
}

async function stats() {
  const [row] = await sequelize.query(
    `SELECT (SELECT COUNT(*) FROM users) AS users_total,
            (SELECT COUNT(*) FROM users WHERE status = 'active') AS users_active,
            (SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL '30 days') AS users_new_30d,
            (SELECT COUNT(*) FROM accounts) AS accounts_total,
            (SELECT COUNT(*) FROM transactions) AS transactions_total,
            (SELECT COUNT(*) FROM transactions WHERE created_at >= NOW() - INTERVAL '30 days') AS transactions_30d,
            (SELECT COUNT(DISTINCT user_id) FROM transactions WHERE created_at >= NOW() - INTERVAL '30 days') AS users_engaged_30d,
            (SELECT COUNT(*) FROM categories WHERE user_id IS NULL) AS default_categories`,
    { type: QueryTypes.SELECT },
  );
  const signups = await sequelize.query(
    `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, COUNT(*)::int AS total
       FROM users WHERE created_at >= date_trunc('month', NOW()) - INTERVAL '5 months'
      GROUP BY 1 ORDER BY 1`,
    { type: QueryTypes.SELECT },
  );
  return { ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)])), signups_by_month: signups };
}

// --- Categorias padrão (globais) ---
async function listDefaultCategories() {
  return Category.findAll({ where: { user_id: null }, order: [['type', 'ASC'], ['name', 'ASC']] });
}

async function createDefaultCategory(data) {
  return Category.create({ ...data, user_id: null, is_default: true, status: 'active' });
}

async function findDefault(id) {
  const category = await Category.findOne({ where: { id, user_id: null } });
  if (!category) throw AppError.notFound('Categoria padrão não encontrada.');
  return category;
}

async function updateDefaultCategory(id, data) {
  const category = await findDefault(id);
  return category.update(data);
}

async function removeDefaultCategory(id) {
  return categoryService.removeCategory(await findDefault(id));
}

module.exports = { listUsers, getUser, updateUserStatus, stats, listDefaultCategories, createDefaultCategory, updateDefaultCategory, removeDefaultCategory };

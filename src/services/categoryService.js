const { Op } = require('sequelize');
const { Category, Transaction, BudgetCategory } = require('../models');
const AppError = require('../utils/AppError');

/** Categorias visíveis ao usuário: globais (padrão) + as dele. */
const visibleWhere = (userId) => ({ [Op.or]: [{ user_id: null }, { user_id: userId }] });

async function list(userId, { type, status }) {
  const where = { ...visibleWhere(userId) };
  if (type) where.type = type;
  if (status !== 'all') where.status = status;
  return Category.findAll({ where, order: [['type', 'ASC'], ['is_default', 'DESC'], ['name', 'ASC']] });
}

async function create(userId, data) {
  return Category.create({ ...data, user_id: userId, is_default: false, status: 'active' }); // RN019
}

async function findEditable(userId, id) {
  const category = await Category.findOne({ where: { id, ...visibleWhere(userId) } });
  if (!category) throw AppError.notFound('Categoria não encontrada.');
  if (category.is_default || category.user_id !== userId) {
    throw AppError.forbidden('Categorias padrão não podem ser alteradas ou excluídas.'); // RN020
  }
  return category;
}

async function update(userId, id, data) {
  const category = await findEditable(userId, id);
  return category.update(data);
}

/** RN021: categoria já usada é desativada, nunca excluída definitivamente. */
async function remove(userId, id) {
  const category = await findEditable(userId, id);
  return removeCategory(category);
}

async function removeCategory(category) {
  const used = (await Transaction.count({ where: { category_id: category.id } }))
    + (await BudgetCategory.count({ where: { category_id: category.id } }));
  if (used > 0) {
    await category.update({ status: 'inactive' });
    return { action: 'deactivated', message: 'Categoria em uso foi desativada.' };
  }
  await category.destroy();
  return { action: 'deleted', message: 'Categoria excluída.' };
}

/** RN022/RN025/RN033: categoria precisa existir, ser visível, estar ativa e ser do tipo correto. */
async function assertUsable(userId, categoryId, type, transaction) {
  const category = await Category.findOne({ where: { id: categoryId, ...visibleWhere(userId) }, transaction });
  const field = 'category_id';
  if (!category) throw AppError.badRequest('Categoria inválida.', [{ field, message: 'Categoria não encontrada' }]);
  if (category.status !== 'active') throw AppError.badRequest('A categoria está desativada.', [{ field, message: 'Categoria desativada' }]);
  if (type && category.type !== type) {
    const label = type === 'income' ? 'receita' : 'despesa';
    throw AppError.badRequest(`A categoria deve ser do tipo ${label}.`, [{ field, message: `Use uma categoria de ${label}` }]);
  }
  return category;
}

module.exports = { list, create, update, remove, removeCategory, assertUsable, visibleWhere };

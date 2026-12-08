const bcrypt = require('bcryptjs');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const { hashPassword, findByEmail } = require('./authService');

async function updateProfile(user, data) {
  if (data.email && data.email !== user.email) {
    const existing = await findByEmail(data.email);
    if (existing && existing.id !== user.id) throw AppError.conflict('Este e-mail já está em uso.');
  }
  await user.update(data);
  return user;
}

async function changePassword(user, { current_password, new_password }) {
  const fresh = await User.findByPk(user.id);
  if (!(await bcrypt.compare(current_password, fresh.password))) throw AppError.badRequest('Senha atual incorreta.');
  await fresh.update({ password: await hashPassword(new_password) });
  return { message: 'Senha alterada com sucesso.' };
}

/**
 * LGPD: exclusão da conta a pedido do titular. Remove o usuário e, em cascata,
 * todos os seus dados financeiros. Exige a senha como confirmação.
 */
async function deleteAccount(user, { password }) {
  const fresh = await User.findByPk(user.id);
  if (!(await bcrypt.compare(password, fresh.password))) throw AppError.badRequest('Senha incorreta.');
  if (fresh.role === 'admin') {
    const admins = await User.count({ where: { role: 'admin', status: 'active' } });
    if (admins <= 1) throw AppError.badRequest('Não é possível excluir o único administrador ativo.');
  }
  await fresh.destroy();
  return { message: 'Conta e dados excluídos com sucesso.' };
}

module.exports = { updateProfile, changePassword, deleteAccount };

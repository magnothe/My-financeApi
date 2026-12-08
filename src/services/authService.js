const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op, fn, col, where } = require('sequelize');
const { User, PasswordReset, sequelize } = require('../models');
const { jwtSecret, jwtExpiresIn, frontendUrl, isProduction } = require('../config/env');
const AppError = require('../utils/AppError');
const mailService = require('./mailService');

const SALT_ROUNDS = 10;
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hora

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS); // RN003
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: jwtExpiresIn });
}

function findByEmail(email) {
  return User.findOne({ where: where(fn('LOWER', col('email')), email.toLowerCase()) });
}

async function register(data) {
  if (await findByEmail(data.email)) throw AppError.conflict('Este e-mail já está cadastrado.'); // RN001
  const user = await User.create({ ...data, password: await hashPassword(data.password), role: 'user', status: 'active' });
  return { token: signToken(user), user };
}

async function login({ email, password }) {
  const user = await findByEmail(email);
  const valid = user && (await bcrypt.compare(password, user.password));
  if (!valid) throw AppError.unauthorized('E-mail ou senha inválidos.');
  if (user.status !== 'active') throw AppError.forbidden('Sua conta está desativada. Contate o suporte.'); // RN007
  return { token: signToken(user), user };
}

/**
 * Gera um token de recuperação (guardamos só o hash). Sem serviço de e-mail configurado,
 * em desenvolvimento o link é devolvido na resposta para facilitar os testes.
 */
async function forgotPassword({ email }) {
  const user = await findByEmail(email);
  const response = { message: 'Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.' };
  if (!user || user.status !== 'active') return response;

  const token = crypto.randomBytes(32).toString('hex');
  await PasswordReset.create({ user_id: user.id, token_hash: sha256(token), expires_at: new Date(Date.now() + RESET_TTL_MS) });

  const resetUrl = `${frontendUrl}/redefinir-senha?token=${token}`;
  try {
    const { sent } = await mailService.sendPasswordReset(user, resetUrl);
    // Sem SMTP em desenvolvimento, devolve o link para facilitar os testes (nunca em produção)
    if (!sent && !isProduction) response.dev_reset_url = resetUrl;
  } catch (err) {
    console.error('[forgot-password] falha ao enviar e-mail:', err.message);
    if (!isProduction) response.dev_reset_url = resetUrl;
  }
  return response;
}

async function resetPassword({ token, password }) {
  return sequelize.transaction(async (transaction) => {
    const reset = await PasswordReset.findOne({
      where: { token_hash: sha256(token), used_at: null, expires_at: { [Op.gt]: new Date() } },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!reset) throw AppError.badRequest('Link de recuperação inválido ou expirado.');

    await User.update({ password: await hashPassword(password) }, { where: { id: reset.user_id }, transaction });
    await reset.update({ used_at: new Date() }, { transaction });
    return { message: 'Senha redefinida com sucesso.' };
  });
}

module.exports = { register, login, forgotPassword, resetPassword, hashPassword, findByEmail, signToken };

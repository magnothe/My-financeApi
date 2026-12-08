const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const AppError = require('../utils/AppError');
const { User } = require('../models');

/** RN004/RN005: exige JWT válido e usuário ativo. */
async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Token não informado.');

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw AppError.unauthorized('Token inválido ou expirado.');
  }

  const user = await User.findByPk(payload.sub);
  if (!user) throw AppError.unauthorized('Usuário não encontrado.');
  if (user.status !== 'active') throw AppError.unauthorized('Conta desativada.');

  req.user = user;
  req.userId = user.id;
  next();
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw AppError.forbidden();
    next();
  };
}

module.exports = { authenticate, requireRole };

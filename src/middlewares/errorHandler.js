const { ZodError } = require('zod');
const { UniqueConstraintError, ForeignKeyConstraintError, ValidationError, DatabaseError } = require('sequelize');
const AppError = require('../utils/AppError');
const { isProduction } = require('../config/env');

function notFound(req, _res, next) {
  next(AppError.notFound(`Rota não encontrada: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message, details: err.details });
  }
  if (err instanceof ZodError) {
    return res.status(422).json({
      error: 'Dados inválidos.',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof UniqueConstraintError) {
    return res.status(409).json({ error: 'Registro duplicado.', details: err.errors?.map((e) => e.path) });
  }
  if (err instanceof ForeignKeyConstraintError) {
    return res.status(409).json({ error: 'Operação viola integridade referencial.' });
  }
  if (err instanceof ValidationError) {
    return res.status(422).json({ error: 'Dados inválidos.', details: err.errors.map((e) => ({ field: e.path, message: e.message })) });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido.' });
  }

  console.error(err);
  const message = !isProduction && err instanceof DatabaseError ? err.message : 'Erro interno do servidor.';
  return res.status(500).json({ error: message });
}

module.exports = { notFound, errorHandler };

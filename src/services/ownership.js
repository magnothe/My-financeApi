const AppError = require('../utils/AppError');

/** RN006: busca um registro garantindo que pertence ao usuário autenticado. */
async function findOwned(Model, id, userId, options = {}) {
  const record = await Model.findOne({ ...options, where: { ...(options.where || {}), id, user_id: userId } });
  if (!record) throw AppError.notFound();
  return record;
}

module.exports = { findOwned };

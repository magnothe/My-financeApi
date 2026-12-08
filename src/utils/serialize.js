const { money } = require('./money');

const MONEY_FIELDS = ['amount', 'initial_balance', 'target_amount', 'limit_amount', 'total_amount', 'credit_limit'];

/** Converte instâncias Sequelize em objetos puros, transformando DECIMAL (string) em number. */
function serialize(instance) {
  if (!instance) return instance;
  if (Array.isArray(instance)) return instance.map(serialize);
  const plain = typeof instance.toJSON === 'function' ? instance.toJSON() : { ...instance };
  for (const key of Object.keys(plain)) {
    const value = plain[key];
    if (MONEY_FIELDS.includes(key) && value !== null && value !== undefined) plain[key] = money(value);
    else if (value && typeof value === 'object' && !(value instanceof Date)) plain[key] = serialize(value);
  }
  return plain;
}

function serializeTransaction(tx) {
  return { ...serialize(tx), effective_status: tx.effectiveStatus };
}

module.exports = { serialize, serializeTransaction };

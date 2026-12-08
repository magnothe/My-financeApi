require('dotenv').config({ quiet: true });

const ssl = process.env.DB_SSL === 'true'
  ? { ssl: { require: true, rejectUnauthorized: false } }
  : {};

const base = {
  use_env_variable: 'DATABASE_URL',
  dialect: 'postgres',
  dialectOptions: { ...ssl },
  logging: false,
  define: { underscored: true, timestamps: true },
  // DECIMAL volta como string: nunca convertemos dinheiro para float no banco.
};

module.exports = {
  development: { ...base },
  test: { ...base },
  production: { ...base },
};

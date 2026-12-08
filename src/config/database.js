require('dotenv').config({ quiet: true });

// Valida o certificado por padrão (Neon/Supabase têm certificados válidos).
// Só use DB_SSL_REJECT_UNAUTHORIZED=false para provedores com certificado autoassinado.
const ssl = process.env.DB_SSL === 'true'
  ? { ssl: { require: true, rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
  : {};

const base = {
  use_env_variable: 'DATABASE_URL',
  dialect: 'postgres',
  dialectOptions: { ...ssl },
  logging: false,
  // Poucas conexões por instância: funciona bem com o pooler do Neon e com serverless
  pool: { max: Number(process.env.DB_POOL_MAX) || 5, min: 0, idle: 10000, acquire: 30000 },
  define: { underscored: true, timestamps: true },
  // DECIMAL volta como string: nunca convertemos dinheiro para float no banco.
};

module.exports = {
  development: { ...base },
  test: { ...base },
  production: { ...base },
};

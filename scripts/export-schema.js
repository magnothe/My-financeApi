/**
 * Gera docs/schema.sql (DDL completo do PostgreSQL) executando as migrations em um banco VAZIO
 * e registrando os comandos SQL emitidos.
 *
 *   SCHEMA_DATABASE_URL=postgres://user:pass@localhost:5432/banco_vazio node scripts/export-schema.js
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');

const url = process.env.SCHEMA_DATABASE_URL;
if (!url) {
  console.error('Defina SCHEMA_DATABASE_URL apontando para um banco vazio.');
  process.exit(1);
}

(async () => {
  const statements = [];
  const sequelize = new Sequelize(url, {
    logging: (sql) => {
      const clean = sql.replace(/^Executing \([^)]*\):\s*/, '').trim();
      if (/^(CREATE|ALTER|DROP|COMMENT)\b/i.test(clean)) statements.push(clean.endsWith(';') ? clean : `${clean};`);
    },
  });
  const qi = sequelize.getQueryInterface();
  const dir = path.join(__dirname, '..', 'src', 'migrations');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    statements.push(`\n-- ${file}`);
    await require(path.join(dir, file)).up(qi, Sequelize);
  }
  await sequelize.close();

  const header = `-- MyFinance — esquema PostgreSQL\n-- Gerado a partir das migrations em ${new Date().toISOString().slice(0, 10)} (scripts/export-schema.js).\n-- Fonte da verdade: src/migrations. Para criar o banco use "npm run db:migrate".\n`;
  const out = path.join(__dirname, '..', 'docs', 'schema.sql');
  fs.writeFileSync(out, `${header}${statements.join('\n')}\n`);
  console.log(`✔ ${out} (${statements.length} comandos)`);
})().catch((err) => { console.error(err); process.exit(1); });

const app = require('./app');
const { port } = require('./config/env');
const { sequelize } = require('./models');
const { startRecurrenceJob } = require('./jobs/recurrenceJob');

async function start() {
  try {
    await sequelize.authenticate();
    console.log('✔ Conectado ao PostgreSQL');
  } catch (err) {
    console.error('✖ Não foi possível conectar ao banco:', err.message);
    process.exit(1);
  }
  app.listen(port, () => console.log(`🚀 MyFinance API rodando em http://localhost:${port}`));
  startRecurrenceJob();
}

start();

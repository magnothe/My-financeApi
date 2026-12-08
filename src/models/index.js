const { Sequelize } = require('sequelize');
const env = process.env.NODE_ENV || 'development';
const config = require('../config/database')[env];

// dialectModule explícito: bundlers serverless (Vercel) não detectam o require dinâmico do 'pg'
const sequelize = new Sequelize(process.env[config.use_env_variable], { ...config, dialectModule: require('pg') });

const db = {
  User: require('./User')(sequelize),
  PasswordReset: require('./PasswordReset')(sequelize),
  Account: require('./Account')(sequelize),
  Category: require('./Category')(sequelize),
  Transaction: require('./Transaction')(sequelize),
  FinancialMovement: require('./FinancialMovement')(sequelize),
  Transfer: require('./Transfer')(sequelize),
  FinancialGoal: require('./FinancialGoal')(sequelize),
  GoalContribution: require('./GoalContribution')(sequelize),
  Budget: require('./Budget')(sequelize),
  BudgetCategory: require('./BudgetCategory')(sequelize),
  CreditCard: require('./CreditCard')(sequelize),
  Invoice: require('./Invoice')(sequelize),
  Purchase: require('./Purchase')(sequelize),
  Installment: require('./Installment')(sequelize),
  RecurringExpense: require('./RecurringExpense')(sequelize),
};

Object.values(db).forEach((model) => model.associate?.(db));

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;

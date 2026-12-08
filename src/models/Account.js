const { Model, DataTypes } = require('sequelize');

const ACCOUNT_TYPES = ['checking', 'savings', 'wallet', 'digital', 'cash', 'investment', 'other'];

module.exports = (sequelize) => {
  class Account extends Model {
    static associate(db) {
      Account.belongsTo(db.User, { foreignKey: 'user_id', as: 'user' });
      Account.hasMany(db.FinancialMovement, { foreignKey: 'account_id', as: 'movements' });
      Account.hasMany(db.Transaction, { foreignKey: 'account_id', as: 'transactions' });
    }
  }

  Account.TYPES = ACCOUNT_TYPES;

  Account.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(80), allowNull: false },
    type: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [ACCOUNT_TYPES] } },
    institution: DataTypes.STRING(80),
    initial_balance: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    color: DataTypes.STRING(9),
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'accounts', underscored: true });

  return Account;
};

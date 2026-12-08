const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class FinancialMovement extends Model {
    static associate(db) {
      FinancialMovement.belongsTo(db.Account, { foreignKey: 'account_id', as: 'account' });
      FinancialMovement.belongsTo(db.Transaction, { foreignKey: 'transaction_id', as: 'transaction' });
      FinancialMovement.belongsTo(db.Transfer, { foreignKey: 'transfer_id', as: 'transfer' });
      FinancialMovement.belongsTo(db.Invoice, { foreignKey: 'invoice_id', as: 'invoice' });
    }
  }

  FinancialMovement.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    transaction_id: DataTypes.INTEGER,
    transfer_id: DataTypes.INTEGER,
    invoice_id: DataTypes.INTEGER,
    type: { type: DataTypes.STRING(3), allowNull: false, validate: { isIn: [['in', 'out']] } },
    kind: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'origin' },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    movement_date: { type: DataTypes.DATEONLY, allowNull: false },
    description: DataTypes.STRING(160),
  }, { sequelize, tableName: 'financial_movements', underscored: true, updatedAt: false });

  return FinancialMovement;
};

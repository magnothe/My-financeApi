const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Transfer extends Model {
    static associate(db) {
      Transfer.belongsTo(db.Account, { foreignKey: 'source_account_id', as: 'sourceAccount' });
      Transfer.belongsTo(db.Account, { foreignKey: 'destination_account_id', as: 'destinationAccount' });
      Transfer.hasMany(db.FinancialMovement, { foreignKey: 'transfer_id', as: 'movements' });
    }
  }

  Transfer.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    source_account_id: { type: DataTypes.INTEGER, allowNull: false },
    destination_account_id: { type: DataTypes.INTEGER, allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    transfer_date: { type: DataTypes.DATEONLY, allowNull: false },
    description: DataTypes.STRING(160),
    reference: { type: DataTypes.STRING(20), allowNull: false },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'completed' },
  }, { sequelize, tableName: 'transfers', underscored: true });

  return Transfer;
};

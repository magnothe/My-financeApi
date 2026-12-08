const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Installment extends Model {
    static associate(db) {
      Installment.belongsTo(db.Purchase, { foreignKey: 'purchase_id', as: 'purchase' });
      Installment.belongsTo(db.Invoice, { foreignKey: 'invoice_id', as: 'invoice' });
    }
  }

  Installment.init({
    purchase_id: { type: DataTypes.INTEGER, allowNull: false },
    invoice_id: { type: DataTypes.INTEGER, allowNull: false },
    installment_number: { type: DataTypes.SMALLINT, allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    due_date: { type: DataTypes.DATEONLY, allowNull: false },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'pending' },
  }, { sequelize, tableName: 'installments', underscored: true });

  return Installment;
};

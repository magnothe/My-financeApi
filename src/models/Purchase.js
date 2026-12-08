const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Purchase extends Model {
    static associate(db) {
      Purchase.belongsTo(db.CreditCard, { foreignKey: 'credit_card_id', as: 'card' });
      Purchase.belongsTo(db.Category, { foreignKey: 'category_id', as: 'category' });
      Purchase.hasMany(db.Installment, { foreignKey: 'purchase_id', as: 'installments' });
    }
  }

  Purchase.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    credit_card_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    description: { type: DataTypes.STRING(160), allowNull: false },
    total_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    purchase_date: { type: DataTypes.DATEONLY, allowNull: false },
    installments_count: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1 },
    notes: DataTypes.TEXT,
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'purchases', underscored: true });

  return Purchase;
};

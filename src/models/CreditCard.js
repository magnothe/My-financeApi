const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class CreditCard extends Model {
    static associate(db) {
      CreditCard.belongsTo(db.Account, { foreignKey: 'account_id', as: 'account' });
      CreditCard.hasMany(db.Invoice, { foreignKey: 'credit_card_id', as: 'invoices' });
      CreditCard.hasMany(db.Purchase, { foreignKey: 'credit_card_id', as: 'purchases' });
    }
  }

  CreditCard.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(80), allowNull: false },
    institution: DataTypes.STRING(80),
    brand: DataTypes.STRING(20),
    last_digits: DataTypes.STRING(4),
    credit_limit: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    closing_day: { type: DataTypes.SMALLINT, allowNull: false },
    due_day: { type: DataTypes.SMALLINT, allowNull: false },
    color: DataTypes.STRING(9),
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'credit_cards', underscored: true });

  return CreditCard;
};

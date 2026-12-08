const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Budget extends Model {
    static associate(db) {
      Budget.hasMany(db.BudgetCategory, { foreignKey: 'budget_id', as: 'items' });
    }
  }

  Budget.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    month: { type: DataTypes.SMALLINT, allowNull: false },
    year: { type: DataTypes.SMALLINT, allowNull: false },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'budgets', underscored: true });

  return Budget;
};

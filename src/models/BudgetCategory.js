const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class BudgetCategory extends Model {
    static associate(db) {
      BudgetCategory.belongsTo(db.Budget, { foreignKey: 'budget_id', as: 'budget' });
      BudgetCategory.belongsTo(db.Category, { foreignKey: 'category_id', as: 'category' });
    }
  }

  BudgetCategory.init({
    budget_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    limit_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  }, { sequelize, tableName: 'budget_categories', underscored: true });

  return BudgetCategory;
};

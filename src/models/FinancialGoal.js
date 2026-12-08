const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class FinancialGoal extends Model {
    static associate(db) {
      FinancialGoal.hasMany(db.GoalContribution, { foreignKey: 'goal_id', as: 'contributions' });
    }
  }

  FinancialGoal.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: DataTypes.TEXT,
    target_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    deadline: DataTypes.DATEONLY,
    color: DataTypes.STRING(9),
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'financial_goals', underscored: true });

  return FinancialGoal;
};

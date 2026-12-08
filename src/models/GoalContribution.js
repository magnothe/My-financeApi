const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class GoalContribution extends Model {
    static associate(db) {
      GoalContribution.belongsTo(db.FinancialGoal, { foreignKey: 'goal_id', as: 'goal' });
    }
  }

  GoalContribution.init({
    goal_id: { type: DataTypes.INTEGER, allowNull: false },
    type: { type: DataTypes.STRING(10), allowNull: false, validate: { isIn: [['deposit', 'withdraw']] } },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    movement_date: { type: DataTypes.DATEONLY, allowNull: false },
    description: DataTypes.STRING(160),
  }, { sequelize, tableName: 'goal_contributions', underscored: true, updatedAt: false });

  return GoalContribution;
};

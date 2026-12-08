const { Model, DataTypes } = require('sequelize');

const FREQUENCIES = ['weekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual'];

module.exports = (sequelize) => {
  class RecurringExpense extends Model {
    static associate(db) {
      RecurringExpense.belongsTo(db.Account, { foreignKey: 'account_id', as: 'account' });
      RecurringExpense.belongsTo(db.Category, { foreignKey: 'category_id', as: 'category' });
      RecurringExpense.hasMany(db.Transaction, { foreignKey: 'recurrence_id', as: 'occurrences' });
    }
  }

  RecurringExpense.FREQUENCIES = FREQUENCIES;

  RecurringExpense.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    description: { type: DataTypes.STRING(160), allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    frequency: { type: DataTypes.STRING(12), allowNull: false, validate: { isIn: [FREQUENCIES] } },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    end_date: DataTypes.DATEONLY,
    due_day: DataTypes.SMALLINT,
    next_occurrence: DataTypes.DATEONLY,
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'recurring_expenses', underscored: true });

  return RecurringExpense;
};

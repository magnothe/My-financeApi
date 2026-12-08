const { Model, DataTypes } = require('sequelize');
const { today } = require('../utils/date');

module.exports = (sequelize) => {
  class Transaction extends Model {
    static associate(db) {
      Transaction.belongsTo(db.User, { foreignKey: 'user_id', as: 'user' });
      Transaction.belongsTo(db.Account, { foreignKey: 'account_id', as: 'account' });
      Transaction.belongsTo(db.Category, { foreignKey: 'category_id', as: 'category' });
      Transaction.hasMany(db.FinancialMovement, { foreignKey: 'transaction_id', as: 'movements' });
      Transaction.belongsTo(db.RecurringExpense, { foreignKey: 'recurrence_id', as: 'recurrence' });
    }

    /** RN037: despesa pendente com vencimento no passado é considerada vencida. */
    get effectiveStatus() {
      const ref = this.due_date || this.competence_date;
      if (this.type === 'expense' && this.status === 'pending' && ref && ref < today()) return 'overdue';
      return this.status;
    }
  }

  Transaction.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    type: { type: DataTypes.STRING(10), allowNull: false, validate: { isIn: [['income', 'expense']] } },
    description: { type: DataTypes.STRING(160), allowNull: false, validate: { notEmpty: true } },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    competence_date: { type: DataTypes.DATEONLY, allowNull: false },
    due_date: DataTypes.DATEONLY,
    payment_date: DataTypes.DATEONLY,
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'pending', validate: { isIn: [['pending', 'paid', 'received', 'cancelled']] } },
    notes: DataTypes.TEXT,
    recurrence_id: DataTypes.INTEGER,
  }, { sequelize, tableName: 'transactions', underscored: true });

  return Transaction;
};

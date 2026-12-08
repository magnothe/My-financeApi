const { Model, DataTypes } = require('sequelize');
const { today } = require('../utils/date');

module.exports = (sequelize) => {
  class Invoice extends Model {
    static associate(db) {
      Invoice.belongsTo(db.CreditCard, { foreignKey: 'credit_card_id', as: 'card' });
      Invoice.belongsTo(db.Account, { foreignKey: 'payment_account_id', as: 'paymentAccount' });
      Invoice.hasMany(db.Installment, { foreignKey: 'invoice_id', as: 'installments' });
    }

    /** open = aceitando compras · closed = fechada aguardando pagamento · overdue · paid */
    get effectiveStatus() {
      if (this.status === 'paid') return 'paid';
      const now = today();
      if (now > this.due_date) return 'overdue';
      if (now > this.closing_date) return 'closed';
      return 'open';
    }
  }

  Invoice.init({
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    credit_card_id: { type: DataTypes.INTEGER, allowNull: false },
    reference_month: { type: DataTypes.SMALLINT, allowNull: false },
    reference_year: { type: DataTypes.SMALLINT, allowNull: false },
    closing_date: { type: DataTypes.DATEONLY, allowNull: false },
    due_date: { type: DataTypes.DATEONLY, allowNull: false },
    total_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'open' },
    paid_at: DataTypes.DATEONLY,
    payment_account_id: DataTypes.INTEGER,
  }, { sequelize, tableName: 'invoices', underscored: true });

  return Invoice;
};

'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const q = (sql) => queryInterface.sequelize.query(sql);

    await queryInterface.createTable('recurring_expenses', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      category_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'categories', key: 'id' }, onDelete: 'NO ACTION' },
      description: { type: Sequelize.STRING(160), allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      frequency: { type: Sequelize.STRING(12), allowNull: false },
      start_date: { type: Sequelize.DATEONLY, allowNull: false },
      end_date: { type: Sequelize.DATEONLY },
      // Dia de vencimento (frequências mensais); ajustado ao último dia em meses curtos
      due_day: { type: Sequelize.SMALLINT },
      next_occurrence: { type: Sequelize.DATEONLY },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('recurring_expenses', ['status', 'next_occurrence']);
    await queryInterface.addIndex('recurring_expenses', ['user_id']);
    await q('ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_amount_positive CHECK (amount > 0)');
    await q("ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_frequency_check CHECK (frequency IN ('weekly','monthly','bimonthly','quarterly','semiannual','annual'))");
    await q("ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_status_check CHECK (status IN ('active','paused','ended'))");
    await q('ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_due_day_range CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31)');
    await q('ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_dates_check CHECK (end_date IS NULL OR end_date >= start_date)'); // RN042

    await queryInterface.addColumn('transactions', 'recurrence_id', {
      type: Sequelize.INTEGER, references: { model: 'recurring_expenses', key: 'id' }, onDelete: 'SET NULL',
    });
    // RN041: uma recorrência nunca gera duas despesas para o mesmo período
    await q('CREATE UNIQUE INDEX transactions_recurrence_unique ON transactions (recurrence_id, competence_date) WHERE recurrence_id IS NOT NULL');
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP INDEX IF EXISTS transactions_recurrence_unique');
    await queryInterface.removeColumn('transactions', 'recurrence_id');
    await queryInterface.dropTable('recurring_expenses');
  },
};

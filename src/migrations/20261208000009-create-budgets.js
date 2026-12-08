'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('budgets', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      month: { type: Sequelize.SMALLINT, allowNull: false },
      year: { type: Sequelize.SMALLINT, allowNull: false },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    // RN069/RN074: um orçamento por mês/ano, mantendo histórico
    await queryInterface.addConstraint('budgets', { type: 'unique', fields: ['user_id', 'year', 'month'], name: 'budgets_period_unique' });
    await queryInterface.sequelize.query('ALTER TABLE budgets ADD CONSTRAINT budgets_month_range CHECK (month BETWEEN 1 AND 12)');

    await queryInterface.createTable('budget_categories', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      budget_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'budgets', key: 'id' }, onDelete: 'CASCADE' },
      category_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'categories', key: 'id' }, onDelete: 'NO ACTION' },
      limit_amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addConstraint('budget_categories', { type: 'unique', fields: ['budget_id', 'category_id'], name: 'budget_categories_unique' });
    await queryInterface.sequelize.query('ALTER TABLE budget_categories ADD CONSTRAINT budget_limit_positive CHECK (limit_amount > 0)');
  },
  async down(queryInterface) {
    await queryInterface.dropTable('budget_categories');
    await queryInterface.dropTable('budgets');
  },
};

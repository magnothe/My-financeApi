'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('financial_goals', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      name: { type: Sequelize.STRING(100), allowNull: false },
      description: { type: Sequelize.TEXT },
      target_amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      start_date: { type: Sequelize.DATEONLY, allowNull: false },
      deadline: { type: Sequelize.DATEONLY },
      color: { type: Sequelize.STRING(9) },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('financial_goals', ['user_id', 'status']);
    await queryInterface.sequelize.query('ALTER TABLE financial_goals ADD CONSTRAINT goals_target_positive CHECK (target_amount > 0)');
    await queryInterface.addConstraint('financial_goals', { type: 'check', fields: ['status'], where: { status: ['active', 'completed', 'archived'] }, name: 'goals_status_check' });

    await queryInterface.createTable('goal_contributions', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      goal_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'financial_goals', key: 'id' }, onDelete: 'CASCADE' },
      type: { type: Sequelize.STRING(10), allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      movement_date: { type: Sequelize.DATEONLY, allowNull: false },
      description: { type: Sequelize.STRING(160) },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('goal_contributions', ['goal_id', 'movement_date']);
    await queryInterface.sequelize.query('ALTER TABLE goal_contributions ADD CONSTRAINT contributions_amount_positive CHECK (amount > 0)');
    await queryInterface.addConstraint('goal_contributions', { type: 'check', fields: ['type'], where: { type: ['deposit', 'withdraw'] }, name: 'contributions_type_check' });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('goal_contributions');
    await queryInterface.dropTable('financial_goals');
  },
};

'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('accounts', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      name: { type: Sequelize.STRING(80), allowNull: false },
      type: { type: Sequelize.STRING(20), allowNull: false },
      institution: { type: Sequelize.STRING(80) },
      initial_balance: { type: Sequelize.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      color: { type: Sequelize.STRING(9) },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('accounts', ['user_id', 'status']);
    await queryInterface.addConstraint('accounts', {
      type: 'check', fields: ['type'], name: 'accounts_type_check',
      where: { type: ['checking', 'savings', 'wallet', 'digital', 'cash', 'investment', 'other'] },
    });
    await queryInterface.addConstraint('accounts', { type: 'check', fields: ['status'], where: { status: ['active', 'inactive'] }, name: 'accounts_status_check' });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('accounts');
  },
};

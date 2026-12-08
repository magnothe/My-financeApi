'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('users', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(120), allowNull: false },
      email: { type: Sequelize.STRING(160), allowNull: false },
      password: { type: Sequelize.STRING(100), allowNull: false },
      phone: { type: Sequelize.STRING(20) },
      birth_date: { type: Sequelize.DATEONLY },
      role: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'user' },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    // RN001: e-mail único (case-insensitive)
    await queryInterface.sequelize.query('CREATE UNIQUE INDEX users_email_unique ON users (LOWER(email))');
    await queryInterface.addConstraint('users', { type: 'check', fields: ['role'], where: { role: ['user', 'admin'] }, name: 'users_role_check' });
    await queryInterface.addConstraint('users', { type: 'check', fields: ['status'], where: { status: ['active', 'inactive'] }, name: 'users_status_check' });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('users');
  },
};

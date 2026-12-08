'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('categories', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      // NULL = categoria global/padrão
      user_id: { type: Sequelize.INTEGER, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      name: { type: Sequelize.STRING(60), allowNull: false },
      type: { type: Sequelize.STRING(10), allowNull: false },
      color: { type: Sequelize.STRING(9), allowNull: false, defaultValue: '#7C3AED' },
      icon: { type: Sequelize.STRING(40), allowNull: false, defaultValue: 'tag' },
      is_default: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('categories', ['user_id', 'type']);
    await queryInterface.addConstraint('categories', { type: 'check', fields: ['type'], where: { type: ['income', 'expense'] }, name: 'categories_type_check' });
    await queryInterface.addConstraint('categories', { type: 'check', fields: ['status'], where: { status: ['active', 'inactive'] }, name: 'categories_status_check' });
    // Sem nomes repetidos por usuário/tipo (e entre as globais)
    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX categories_name_unique ON categories (COALESCE(user_id, 0), type, LOWER(name))',
    );
  },
  async down(queryInterface) {
    await queryInterface.dropTable('categories');
  },
};

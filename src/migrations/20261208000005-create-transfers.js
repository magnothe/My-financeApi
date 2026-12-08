'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('transfers', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      source_account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      destination_account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      transfer_date: { type: Sequelize.DATEONLY, allowNull: false },
      description: { type: Sequelize.STRING(160) },
      reference: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'completed' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('transfers', ['user_id', 'transfer_date']);
    await queryInterface.sequelize.query('ALTER TABLE transfers ADD CONSTRAINT transfers_amount_positive CHECK (amount > 0)');
    // RN058
    await queryInterface.sequelize.query('ALTER TABLE transfers ADD CONSTRAINT transfers_distinct_accounts CHECK (source_account_id <> destination_account_id)');
    await queryInterface.addConstraint('transfers', { type: 'check', fields: ['status'], where: { status: ['completed', 'cancelled'] }, name: 'transfers_status_check' });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('transfers');
  },
};

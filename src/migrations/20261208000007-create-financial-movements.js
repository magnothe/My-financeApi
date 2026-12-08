'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('financial_movements', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      transaction_id: { type: Sequelize.INTEGER, references: { model: 'transactions', key: 'id' }, onDelete: 'NO ACTION' },
      transfer_id: { type: Sequelize.INTEGER, references: { model: 'transfers', key: 'id' }, onDelete: 'NO ACTION' },
      // in = entrada, out = saída
      type: { type: Sequelize.STRING(3), allowNull: false },
      // origin = movimento original; reversal = estorno de um movimento anterior
      kind: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'origin' },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      movement_date: { type: Sequelize.DATEONLY, allowNull: false },
      description: { type: Sequelize.STRING(160) },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('financial_movements', ['account_id', 'movement_date']);
    await queryInterface.addIndex('financial_movements', ['user_id', 'movement_date']);

    const q = (sql) => queryInterface.sequelize.query(sql);
    await q("ALTER TABLE financial_movements ADD CONSTRAINT movements_type_check CHECK (type IN ('in','out'))");
    await q("ALTER TABLE financial_movements ADD CONSTRAINT movements_kind_check CHECK (kind IN ('origin','reversal'))");
    await q('ALTER TABLE financial_movements ADD CONSTRAINT movements_amount_positive CHECK (amount > 0)');
    // Um movimento pertence a um lançamento OU a uma transferência
    await q('ALTER TABLE financial_movements ADD CONSTRAINT movements_single_source CHECK (NOT (transaction_id IS NOT NULL AND transfer_id IS NOT NULL))');
    // RN039: um lançamento só gera UM movimento original e UM estorno — nunca é contado duas vezes
    await q('CREATE UNIQUE INDEX movements_transaction_unique ON financial_movements (transaction_id, kind) WHERE transaction_id IS NOT NULL');
    await q('CREATE UNIQUE INDEX movements_transfer_unique ON financial_movements (transfer_id, type, kind) WHERE transfer_id IS NOT NULL');
  },
  async down(queryInterface) {
    await queryInterface.dropTable('financial_movements');
  },
};

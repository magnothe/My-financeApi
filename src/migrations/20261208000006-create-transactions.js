'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('transactions', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      category_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'categories', key: 'id' }, onDelete: 'NO ACTION' },
      type: { type: Sequelize.STRING(10), allowNull: false },
      description: { type: Sequelize.STRING(160), allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      competence_date: { type: Sequelize.DATEONLY, allowNull: false },
      due_date: { type: Sequelize.DATEONLY },
      payment_date: { type: Sequelize.DATEONLY },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'pending' },
      notes: { type: Sequelize.TEXT },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('transactions', ['user_id', 'type', 'competence_date']);
    await queryInterface.addIndex('transactions', ['user_id', 'status', 'due_date']);
    await queryInterface.addIndex('transactions', ['user_id', 'payment_date']);
    await queryInterface.addIndex('transactions', ['account_id']);
    await queryInterface.addIndex('transactions', ['category_id']);

    const q = (sql) => queryInterface.sequelize.query(sql);
    await q("ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('income','expense'))");
    await q("ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('pending','paid','received','cancelled'))");
    await q('ALTER TABLE transactions ADD CONSTRAINT transactions_amount_positive CHECK (amount > 0)'); // RN024/RN032
    // Receita nunca fica "paga" e despesa nunca fica "recebida"
    await q("ALTER TABLE transactions ADD CONSTRAINT transactions_status_by_type CHECK ((type = 'income' AND status <> 'paid') OR (type = 'expense' AND status <> 'received'))");
    // RN036: lançamento efetivado precisa de data de pagamento
    await q("ALTER TABLE transactions ADD CONSTRAINT transactions_payment_date_required CHECK (status NOT IN ('paid','received') OR payment_date IS NOT NULL)");
  },
  async down(queryInterface) {
    await queryInterface.dropTable('transactions');
  },
};

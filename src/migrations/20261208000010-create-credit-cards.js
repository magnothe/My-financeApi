'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const q = (sql) => queryInterface.sequelize.query(sql);

    await queryInterface.createTable('credit_cards', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      // Conta usada para pagar a fatura
      account_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      name: { type: Sequelize.STRING(80), allowNull: false },
      institution: { type: Sequelize.STRING(80) },
      brand: { type: Sequelize.STRING(20) },
      last_digits: { type: Sequelize.STRING(4) },
      credit_limit: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      closing_day: { type: Sequelize.SMALLINT, allowNull: false },
      due_day: { type: Sequelize.SMALLINT, allowNull: false },
      color: { type: Sequelize.STRING(9) },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('credit_cards', ['user_id', 'status']);
    await q('ALTER TABLE credit_cards ADD CONSTRAINT cards_limit_positive CHECK (credit_limit > 0)'); // RN045
    await q('ALTER TABLE credit_cards ADD CONSTRAINT cards_closing_day_range CHECK (closing_day BETWEEN 1 AND 31)'); // RN046
    await q('ALTER TABLE credit_cards ADD CONSTRAINT cards_due_day_range CHECK (due_day BETWEEN 1 AND 31)');
    await q("ALTER TABLE credit_cards ADD CONSTRAINT cards_status_check CHECK (status IN ('active','inactive'))");
    await q("ALTER TABLE credit_cards ADD CONSTRAINT cards_last_digits_check CHECK (last_digits IS NULL OR last_digits ~ '^[0-9]{4}$')");

    await queryInterface.createTable('invoices', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      credit_card_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'credit_cards', key: 'id' }, onDelete: 'CASCADE' },
      reference_month: { type: Sequelize.SMALLINT, allowNull: false },
      reference_year: { type: Sequelize.SMALLINT, allowNull: false },
      closing_date: { type: Sequelize.DATEONLY, allowNull: false },
      due_date: { type: Sequelize.DATEONLY, allowNull: false },
      // Valor pago (o total da fatura é sempre calculado a partir das parcelas)
      total_amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'open' },
      paid_at: { type: Sequelize.DATEONLY },
      payment_account_id: { type: Sequelize.INTEGER, references: { model: 'accounts', key: 'id' }, onDelete: 'NO ACTION' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addConstraint('invoices', { type: 'unique', fields: ['credit_card_id', 'reference_year', 'reference_month'], name: 'invoices_period_unique' });
    await queryInterface.addIndex('invoices', ['user_id', 'due_date']);
    await q('ALTER TABLE invoices ADD CONSTRAINT invoices_month_range CHECK (reference_month BETWEEN 1 AND 12)');
    await q("ALTER TABLE invoices ADD CONSTRAINT invoices_status_check CHECK (status IN ('open','paid'))");
    await q("ALTER TABLE invoices ADD CONSTRAINT invoices_paid_requires_date CHECK (status <> 'paid' OR paid_at IS NOT NULL)");

    await queryInterface.createTable('purchases', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      credit_card_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'credit_cards', key: 'id' }, onDelete: 'CASCADE' },
      category_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'categories', key: 'id' }, onDelete: 'NO ACTION' },
      description: { type: Sequelize.STRING(160), allowNull: false },
      total_amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      purchase_date: { type: Sequelize.DATEONLY, allowNull: false },
      installments_count: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 1 },
      notes: { type: Sequelize.TEXT },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'active' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('purchases', ['user_id', 'purchase_date']);
    await queryInterface.addIndex('purchases', ['credit_card_id']);
    await q('ALTER TABLE purchases ADD CONSTRAINT purchases_total_positive CHECK (total_amount > 0)'); // RN052
    await q('ALTER TABLE purchases ADD CONSTRAINT purchases_installments_range CHECK (installments_count BETWEEN 1 AND 72)'); // RN053
    await q("ALTER TABLE purchases ADD CONSTRAINT purchases_status_check CHECK (status IN ('active','cancelled'))");

    await queryInterface.createTable('installments', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      purchase_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'purchases', key: 'id' }, onDelete: 'CASCADE' },
      invoice_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'invoices', key: 'id' }, onDelete: 'NO ACTION' },
      installment_number: { type: Sequelize.SMALLINT, allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      due_date: { type: Sequelize.DATEONLY, allowNull: false },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'pending' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addConstraint('installments', { type: 'unique', fields: ['purchase_id', 'installment_number'], name: 'installments_number_unique' });
    await queryInterface.addIndex('installments', ['invoice_id', 'status']);
    await q('ALTER TABLE installments ADD CONSTRAINT installments_amount_positive CHECK (amount > 0)');
    await q("ALTER TABLE installments ADD CONSTRAINT installments_status_check CHECK (status IN ('pending','paid','cancelled'))");

    // Pagamento de fatura gera movimentação de saída (RN050) — nunca duas vezes
    await queryInterface.addColumn('financial_movements', 'invoice_id', {
      type: Sequelize.INTEGER, references: { model: 'invoices', key: 'id' }, onDelete: 'NO ACTION',
    });
    await q('ALTER TABLE financial_movements DROP CONSTRAINT movements_single_source');
    await q(`ALTER TABLE financial_movements ADD CONSTRAINT movements_single_source CHECK (
      (CASE WHEN transaction_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN transfer_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN invoice_id IS NOT NULL THEN 1 ELSE 0 END) <= 1)`);
    await q('CREATE UNIQUE INDEX movements_invoice_unique ON financial_movements (invoice_id, kind) WHERE invoice_id IS NOT NULL');
  },

  async down(queryInterface) {
    const q = (sql) => queryInterface.sequelize.query(sql);
    await q('DROP INDEX IF EXISTS movements_invoice_unique');
    await q('ALTER TABLE financial_movements DROP CONSTRAINT movements_single_source');
    await queryInterface.removeColumn('financial_movements', 'invoice_id');
    await q('ALTER TABLE financial_movements ADD CONSTRAINT movements_single_source CHECK (NOT (transaction_id IS NOT NULL AND transfer_id IS NOT NULL))');
    await queryInterface.dropTable('installments');
    await queryInterface.dropTable('purchases');
    await queryInterface.dropTable('invoices');
    await queryInterface.dropTable('credit_cards');
  },
};

'use strict';

/**
 * VIEW que unifica as despesas "comuns" (transactions) e as parcelas de cartão.
 *
 * Por que: a compra no cartão É a despesa (com categoria); o pagamento da fatura é só a
 * saída de caixa. Dashboard, orçamentos e relatórios leem desta view, então cada compra
 * entra uma única vez como despesa (RN051) e o pagamento da fatura nunca vira despesa.
 *
 *  - competence_date / due_date da parcela = vencimento da fatura em que ela caiu
 *  - payment_date = data em que a fatura foi paga
 */
const VIEW = `
CREATE VIEW expense_entries AS
  SELECT
    'transaction'::text      AS source,
    t.id                     AS source_id,
    t.user_id,
    t.category_id,
    t.account_id,
    NULL::integer            AS credit_card_id,
    t.description,
    t.amount,
    t.competence_date,
    t.due_date,
    t.payment_date,
    t.status
  FROM transactions t
  WHERE t.type = 'expense'
UNION ALL
  SELECT
    'card'::text,
    i.id,
    p.user_id,
    p.category_id,
    c.account_id,
    p.credit_card_id,
    CASE WHEN p.installments_count > 1
         THEN p.description || ' (' || i.installment_number || '/' || p.installments_count || ')'
         ELSE p.description END,
    i.amount,
    inv.due_date,
    inv.due_date,
    inv.paid_at,
    i.status
  FROM installments i
  JOIN purchases p     ON p.id = i.purchase_id
  JOIN invoices inv    ON inv.id = i.invoice_id
  JOIN credit_cards c  ON c.id = p.credit_card_id
`;

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(VIEW);
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP VIEW IF EXISTS expense_entries');
  },
};

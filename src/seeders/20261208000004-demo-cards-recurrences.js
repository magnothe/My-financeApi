'use strict';
/**
 * Cartão, compras parceladas, faturas e recorrências do usuário demo.
 * Usa os próprios services, garantindo que os dados respeitem as regras de negócio.
 */
require('dotenv').config({ quiet: true });

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthsFromNow = (n, day) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() + n, day)); };

module.exports = {
  async up(queryInterface) {
    if (process.env.SEED_DEMO === 'false') return;
    const q = queryInterface.sequelize;
    const [[user]] = await q.query("SELECT id FROM users WHERE email = 'demo@myfinance.com'");
    if (!user) return;
    const [[hasCard]] = await q.query('SELECT COUNT(*)::int AS n FROM credit_cards WHERE user_id = :id', { replacements: { id: user.id } });
    if (hasCard.n > 0) return;

    const cards = require('../services/creditCardService');
    const recurrences = require('../services/recurrenceService');
    const [[account]] = await q.query("SELECT id FROM accounts WHERE user_id = :id AND type = 'checking' LIMIT 1", { replacements: { id: user.id } });
    const [cats] = await q.query("SELECT id, name FROM categories WHERE user_id IS NULL AND type = 'expense'");
    const cat = (name) => cats.find((c) => c.name === name).id;

    const card = await cards.create(user.id, {
      name: 'Roxinho Platinum', institution: 'Banco Roxo', brand: 'Mastercard', last_digits: '4821',
      credit_limit: 800000, closing_day: 3, due_day: 10, account_id: account.id, color: '#6A1BF0',
    });

    const purchases = [
      ['Notebook de trabalho', 'Compras', 420000, 10, monthsFromNow(-3, 12)],
      ['Passagens aéreas', 'Viagens', 186000, 6, monthsFromNow(-2, 20)],
      ['Farmácia', 'Saúde', 12890, 1, monthsFromNow(-1, 8)],
      ['Mercado do mês', 'Alimentação', 54320, 1, monthsFromNow(-1, 15)],
      ['Tênis de corrida', 'Lazer', 59990, 3, monthsFromNow(0, 2)],
      ['Streaming anual', 'Assinaturas', 23880, 1, monthsFromNow(0, 4)],
    ];
    for (const [description, category, total, count, date] of purchases) {
      await cards.createPurchase(user.id, {
        credit_card_id: card.id, category_id: cat(category), description, total_amount: total, installments_count: count, purchase_date: date,
      });
    }

    // Paga as faturas já vencidas, deixando a mais recente fechada (a pagar)
    const invoices = await cards.listInvoices(user.id, card.id);
    const payable = invoices
      .filter((i) => ['closed', 'overdue'].includes(i.effective_status) && i.total_amount > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    for (const inv of payable.slice(0, -1)) {
      await cards.payInvoice(user.id, inv.id, { payment_date: inv.due_date });
    }

    await recurrences.create(user.id, {
      description: 'Plano de saúde', amount: 38990, category_id: cat('Saúde'), account_id: account.id,
      frequency: 'monthly', start_date: monthsFromNow(0, 5), due_day: 5,
    });
    await recurrences.create(user.id, {
      description: 'Seguro do carro', amount: 32000, category_id: cat('Transporte'), account_id: account.id,
      frequency: 'quarterly', start_date: monthsFromNow(0, 25), due_day: 25,
    });
    await recurrences.create(user.id, {
      description: 'IPTU', amount: 18000, category_id: cat('Moradia'), account_id: account.id,
      frequency: 'monthly', start_date: monthsFromNow(1, 15), end_date: monthsFromNow(10, 15), due_day: 15,
    });
  },

  async down(queryInterface) {
    const q = queryInterface.sequelize;
    const [[user]] = await q.query("SELECT id FROM users WHERE email = 'demo@myfinance.com'");
    if (!user) return;
    const r = { replacements: { id: user.id } };
    await q.query('DELETE FROM transactions WHERE recurrence_id IN (SELECT id FROM recurring_expenses WHERE user_id = :id)', r);
    await q.query('DELETE FROM recurring_expenses WHERE user_id = :id', r);
    await q.query('DELETE FROM financial_movements WHERE invoice_id IN (SELECT id FROM invoices WHERE user_id = :id)', r);
    await q.query('DELETE FROM installments WHERE purchase_id IN (SELECT id FROM purchases WHERE user_id = :id)', r);
    await q.query('DELETE FROM purchases WHERE user_id = :id', r);
    await q.query('DELETE FROM invoices WHERE user_id = :id', r);
    await q.query('DELETE FROM credit_cards WHERE user_id = :id', r);
  },
};

'use strict';
/**
 * Usuário de demonstração com 6 meses de histórico:
 *   demo@myfinance.com / Demo@12345
 * Desative com SEED_DEMO=false.
 */
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');

const EMAIL = 'demo@myfinance.com';
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

module.exports = {
  async up(queryInterface) {
    if (process.env.SEED_DEMO === 'false') return;
    const q = queryInterface.sequelize;
    const [exists] = await q.query('SELECT id FROM users WHERE email = :e', { replacements: { e: EMAIL } });
    if (exists.length) return;

    const now = new Date();
    const stamps = { created_at: now, updated_at: now };
    const [user] = await queryInterface.bulkInsert('users', [{
      name: 'Clarissa Bates', email: EMAIL, password: await bcrypt.hash('Demo@12345', 10),
      phone: '(11) 98888-7777', role: 'user', status: 'active', ...stamps,
    }], { returning: true });

    const accounts = await queryInterface.bulkInsert('accounts', [
      { user_id: user.id, name: 'Conta Corrente', type: 'checking', institution: 'Banco Roxo', initial_balance: '3500.00', color: '#6D28D9', status: 'active', ...stamps },
      { user_id: user.id, name: 'Poupança', type: 'savings', institution: 'Banco Roxo', initial_balance: '8000.00', color: '#0EA5E9', status: 'active', ...stamps },
      { user_id: user.id, name: 'Carteira', type: 'cash', institution: null, initial_balance: '250.00', color: '#F59E0B', status: 'active', ...stamps },
    ], { returning: true });
    const [checking, savings, wallet] = accounts;

    const [cats] = await q.query('SELECT id, name, type FROM categories WHERE user_id IS NULL');
    const cat = (name, type) => cats.find((c) => c.name === name && c.type === type).id;

    const todayIso = iso(now);
    const txs = [];
    for (let back = 5; back >= 0; back -= 1) {
      const ref = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const day = (d) => iso(new Date(ref.getFullYear(), ref.getMonth(), Math.min(d, 28)));
      const vary = (base, spread) => (base + ((back * 37 + spread * 13) % spread)).toFixed(2);
      const plan = [
        ['income', 'Salário mensal', '8500.00', 'Salário', checking.id, 5],
        ['income', 'Projeto freelance', vary(900, 1400), 'Freelance', checking.id, 18],
        ['expense', 'Aluguel', '2200.00', 'Moradia', checking.id, 10],
        ['expense', 'Supermercado', vary(780, 260), 'Alimentação', checking.id, 8],
        ['expense', 'Restaurantes', vary(240, 180), 'Alimentação', wallet.id, 21],
        ['expense', 'Combustível', vary(320, 120), 'Transporte', checking.id, 14],
        ['expense', 'Internet + Streaming', '189.90', 'Assinaturas', checking.id, 15],
        ['expense', 'Energia elétrica', vary(160, 90), 'Contas domésticas', checking.id, 20],
        ['expense', 'Academia', '119.90', 'Saúde', checking.id, 5],
        ['expense', 'Cinema e passeios', vary(150, 200), 'Lazer', wallet.id, 25],
      ];
      if (back % 2 === 0) plan.push(['expense', 'Compras online', vary(300, 500), 'Compras', checking.id, 12]);
      if (back === 3) plan.push(['expense', 'Curso de inglês', '450.00', 'Educação', checking.id, 9]);

      for (const [type, description, amount, catName, accountId, d] of plan) {
        const date = day(d);
        const settled = date <= todayIso && !(back === 0 && ['Energia elétrica', 'Cinema e passeios'].includes(description));
        txs.push({
          user_id: user.id, account_id: accountId, category_id: cat(catName, type), type, description, amount,
          competence_date: date, due_date: type === 'expense' ? date : null,
          payment_date: settled ? date : null,
          status: settled ? (type === 'income' ? 'received' : 'paid') : 'pending',
          ...stamps,
        });
      }
    }
    // Conta futura e uma vencida para popular "próximos vencimentos"
    const future = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6);
    txs.push({ user_id: user.id, account_id: checking.id, category_id: cat('Contas domésticas', 'expense'), type: 'expense', description: 'Conta de água', amount: '96.40', competence_date: iso(future), due_date: iso(future), status: 'pending', ...stamps });

    const inserted = await queryInterface.bulkInsert('transactions', txs, { returning: true });
    const movements = inserted.filter((t) => t.status !== 'pending').map((t) => ({
      user_id: user.id, account_id: t.account_id, transaction_id: t.id, type: t.type === 'income' ? 'in' : 'out',
      kind: 'origin', amount: t.amount, movement_date: t.payment_date, description: t.description, created_at: now,
    }));

    const tDate = iso(new Date(now.getFullYear(), now.getMonth() - 1, 6));
    const [transfer] = await queryInterface.bulkInsert('transfers', [{
      user_id: user.id, source_account_id: checking.id, destination_account_id: savings.id, amount: '1000.00',
      transfer_date: tDate, description: 'Reserva mensal', reference: '11788889028711', status: 'completed', ...stamps,
    }], { returning: true });
    movements.push(
      { user_id: user.id, account_id: checking.id, transfer_id: transfer.id, type: 'out', kind: 'origin', amount: '1000.00', movement_date: tDate, description: 'Reserva mensal', created_at: now },
      { user_id: user.id, account_id: savings.id, transfer_id: transfer.id, type: 'in', kind: 'origin', amount: '1000.00', movement_date: tDate, description: 'Reserva mensal', created_at: now },
    );
    await queryInterface.bulkInsert('financial_movements', movements);

    const goals = await queryInterface.bulkInsert('financial_goals', [
      { user_id: user.id, name: 'Viagem para o Chile', description: 'Férias de julho', target_amount: '5000.00', start_date: iso(new Date(now.getFullYear(), now.getMonth() - 4, 1)), deadline: iso(new Date(now.getFullYear(), now.getMonth() + 7, 1)), color: '#7C3AED', status: 'active', ...stamps },
      { user_id: user.id, name: 'Reserva de emergência', description: '6 meses de custo de vida', target_amount: '10000.00', start_date: iso(new Date(now.getFullYear(), now.getMonth() - 5, 1)), deadline: null, color: '#16A34A', status: 'active', ...stamps },
      { user_id: user.id, name: 'Notebook novo', description: null, target_amount: '4500.00', start_date: iso(new Date(now.getFullYear(), now.getMonth() - 3, 1)), deadline: iso(new Date(now.getFullYear(), now.getMonth() + 2, 1)), color: '#0EA5E9', status: 'active', ...stamps },
    ], { returning: true });
    const contrib = (goal, amount, monthsAgo) => ({ goal_id: goal.id, type: 'deposit', amount, movement_date: iso(new Date(now.getFullYear(), now.getMonth() - monthsAgo, 10)), description: 'Aporte mensal', created_at: now });
    await queryInterface.bulkInsert('goal_contributions', [
      contrib(goals[0], '800.00', 3), contrib(goals[0], '800.00', 2), contrib(goals[0], '700.00', 1),
      contrib(goals[1], '1500.00', 4), contrib(goals[1], '1500.00', 2), contrib(goals[1], '1200.00', 0),
      contrib(goals[2], '1200.00', 2), contrib(goals[2], '1000.00', 1),
    ]);

    const [budget] = await queryInterface.bulkInsert('budgets', [{ user_id: user.id, month: now.getMonth() + 1, year: now.getFullYear(), status: 'active', ...stamps }], { returning: true });
    await queryInterface.bulkInsert('budget_categories', [
      ['Alimentação', '1100.00'], ['Transporte', '400.00'], ['Lazer', '300.00'], ['Compras', '500.00'], ['Assinaturas', '200.00'],
    ].map(([name, limit]) => ({ budget_id: budget.id, category_id: cat(name, 'expense'), limit_amount: limit, ...stamps })));
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: EMAIL });
  },
};

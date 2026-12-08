'use strict';

const expense = [
  ['Alimentação', '#F97316', 'utensils'],
  ['Moradia', '#7C3AED', 'house'],
  ['Transporte', '#0EA5E9', 'car'],
  ['Saúde', '#EF4444', 'heart-pulse'],
  ['Educação', '#6366F1', 'graduation-cap'],
  ['Lazer', '#EC4899', 'gamepad-2'],
  ['Compras', '#D946EF', 'shopping-bag'],
  ['Contas domésticas', '#F59E0B', 'receipt'],
  ['Assinaturas', '#14B8A6', 'repeat'],
  ['Viagens', '#06B6D4', 'plane'],
  ['Outros', '#64748B', 'ellipsis'],
];

const income = [
  ['Salário', '#16A34A', 'briefcase'],
  ['Freelance', '#22C55E', 'laptop'],
  ['Vendas', '#84CC16', 'store'],
  ['Investimentos', '#10B981', 'trending-up'],
  ['Rendimentos', '#059669', 'piggy-bank'],
  ['Outros', '#64748B', 'circle-plus'],
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const rows = [
      ...expense.map(([name, color, icon]) => ({ name, color, icon, type: 'expense' })),
      ...income.map(([name, color, icon]) => ({ name, color, icon, type: 'income' })),
    ].map((c) => ({ ...c, user_id: null, is_default: true, status: 'active', created_at: now, updated_at: now }));

    const [existing] = await queryInterface.sequelize.query('SELECT COUNT(*)::int AS n FROM categories WHERE user_id IS NULL');
    if (existing[0].n > 0) return;
    await queryInterface.bulkInsert('categories', rows);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('categories', { user_id: null });
  },
};

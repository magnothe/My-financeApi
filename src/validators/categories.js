const { z, color } = require('./common');

const create = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  type: z.enum(['income', 'expense'], 'Tipo deve ser receita ou despesa'), // RN018
  color: color.default('#7C3AED'),
  icon: z.string().trim().max(40).default('tag'),
});

const update = create.omit({ type: true }).partial().extend({ status: z.enum(['active', 'inactive']).optional() });

const list = z.object({
  type: z.enum(['income', 'expense']).optional(),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
});

module.exports = { create, update, list };

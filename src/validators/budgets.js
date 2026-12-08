const { z, id, positiveMoney } = require('./common');

const items = z
  .array(z.object({ category_id: id, limit_amount: positiveMoney })) // RN070
  .min(1, 'Informe ao menos uma categoria')
  .refine((arr) => new Set(arr.map((i) => i.category_id)).size === arr.length, 'Categorias repetidas no orçamento');

const create = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  items,
});

const update = z.object({ items: items.optional(), status: z.enum(['active', 'closed']).optional() });

module.exports = { create, update };

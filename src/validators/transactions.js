const { z, date, positiveMoney, id, optionalText, pagination } = require('./common');

const base = {
  description: z.string().trim().min(1, 'Informe a descrição').max(160), // RN023/RN031
  amount: positiveMoney, // RN024/RN032
  category_id: id,
  account_id: id, // RN026
  competence_date: date,
  due_date: date.optional().nullable(),
  notes: optionalText(2000),
};

const create = z.object({
  ...base,
  type: z.enum(['income', 'expense']),
  status: z.enum(['pending', 'paid', 'received']).default('pending'),
  payment_date: date.optional().nullable(),
});

const update = z.object(base).partial();

const settle = z.object({ payment_date: date.optional() });

const list = z.object({
  ...pagination,
  type: z.enum(['income', 'expense']).optional(),
  status: z.enum(['pending', 'paid', 'received', 'cancelled', 'overdue']).optional(),
  category_id: id.optional(),
  account_id: id.optional(),
  start_date: date.optional(),
  end_date: date.optional(),
  date_field: z.enum(['competence_date', 'due_date', 'payment_date']).default('competence_date'),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).default('date_desc'),
});

const remove = z.object({ mode: z.enum(['delete', 'cancel']).optional() });

module.exports = { create, update, settle, list, remove };

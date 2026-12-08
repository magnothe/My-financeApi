const { z, date, positiveMoney, id } = require('./common');

const FREQ = ['weekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual'];

const create = z.object({
  description: z.string().trim().min(1, 'Informe a descrição').max(160),
  amount: positiveMoney,
  category_id: id,
  account_id: id,
  frequency: z.enum(FREQ, 'Frequência inválida'),
  start_date: date,
  end_date: date.optional().nullable(), // RN042
  due_day: z.coerce.number().int().min(1).max(31).optional().nullable(),
}).refine((d) => !d.end_date || d.end_date >= d.start_date, { message: 'A data final deve ser posterior à inicial', path: ['end_date'] });

const update = z.object({
  description: z.string().trim().min(1).max(160).optional(),
  amount: positiveMoney.optional(),
  category_id: id.optional(),
  account_id: id.optional(),
  end_date: date.optional().nullable(),
  due_day: z.coerce.number().int().min(1).max(31).optional(),
  apply_to: z.enum(['future', 'future_and_pending']).default('future'), // RN044
});

const list = z.object({ status: z.enum(['active', 'paused', 'ended', 'all']).default('all') });

module.exports = { create, update, list };

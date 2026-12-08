const { z, date, positiveMoney, optionalText, color } = require('./common');

const create = z.object({
  name: z.string().trim().min(1, 'Informe o nome da meta').max(100),
  description: optionalText(2000),
  target_amount: positiveMoney, // RN063
  start_date: date.optional(),
  deadline: date.optional().nullable(),
  color: color.optional().nullable(),
});

const update = create.partial().extend({ status: z.enum(['active', 'archived']).optional() });

const contribution = z.object({
  type: z.enum(['deposit', 'withdraw']),
  amount: positiveMoney,
  movement_date: date.optional(),
  description: optionalText(160),
});

const list = z.object({ status: z.enum(['active', 'completed', 'archived', 'all']).default('all') });

module.exports = { create, update, contribution, list };

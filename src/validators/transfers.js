const { z, date, positiveMoney, id, optionalText, pagination } = require('./common');

const create = z
  .object({
    source_account_id: id,
    destination_account_id: id,
    amount: positiveMoney, // RN059
    transfer_date: date,
    description: optionalText(160),
  })
  .refine((d) => d.source_account_id !== d.destination_account_id, {
    message: 'A conta de destino deve ser diferente da conta de origem', // RN058
    path: ['destination_account_id'],
  });

const list = z.object({
  ...pagination,
  account_id: id.optional(),
  start_date: date.optional(),
  end_date: date.optional(),
  status: z.enum(['completed', 'cancelled']).optional(),
});

module.exports = { create, list };

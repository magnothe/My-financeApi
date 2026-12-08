const { z, date, positiveMoney, id, optionalText, color, pagination } = require('./common');

const day = z.coerce.number().int().min(1, 'Dia inválido').max(31, 'Dia inválido'); // RN046

const create = z.object({
  name: z.string().trim().min(1, 'Informe o nome do cartão').max(80),
  institution: optionalText(80),
  brand: optionalText(20),
  last_digits: z.string().regex(/^\d{4}$/, 'Informe os 4 últimos dígitos').optional().nullable(),
  credit_limit: positiveMoney, // RN045
  closing_day: day,
  due_day: day,
  account_id: id,
  color: color.optional().nullable(),
});

const update = create.partial().extend({ status: z.enum(['active', 'inactive']).optional() });
const list = z.object({ status: z.enum(['active', 'inactive', 'all']).default('all') });
const payInvoice = z.object({ account_id: id.optional(), payment_date: date.optional() });
const listInvoices = z.object({ status: z.enum(['open', 'closed', 'overdue', 'paid']).optional() });

const createPurchase = z.object({
  credit_card_id: id,
  category_id: id,
  description: z.string().trim().min(1, 'Informe a descrição').max(160),
  total_amount: positiveMoney, // RN052
  purchase_date: date,
  installments_count: z.coerce.number().int('Parcelas deve ser um número inteiro').min(1, 'Mínimo 1 parcela').max(72, 'Máximo 72 parcelas').default(1), // RN053
  notes: optionalText(2000),
});

const listPurchases = z.object({
  ...pagination,
  credit_card_id: id.optional(),
  status: z.enum(['active', 'cancelled']).optional(),
  start_date: date.optional(),
  end_date: date.optional(),
});

module.exports = { create, update, list, payInvoice, listInvoices, createPurchase, listPurchases };

const { z, anyMoney, optionalText, color } = require('./common');
const ACCOUNT_TYPES = ['checking', 'savings', 'wallet', 'digital', 'cash', 'investment', 'other'];

const create = z.object({
  name: z.string().trim().min(1, 'Informe o nome da conta').max(80),
  type: z.enum(ACCOUNT_TYPES, 'Tipo de conta inválido'),
  institution: optionalText(80),
  initial_balance: anyMoney, // RN014: obrigatório no cadastro
  color: color.optional().nullable(),
});

const update = create.partial().extend({ status: z.enum(['active', 'inactive']).optional() });

const list = z.object({ status: z.enum(['active', 'inactive', 'all']).default('all') });

module.exports = { create, update, list };

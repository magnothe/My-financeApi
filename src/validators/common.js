const { z } = require('zod');
const { toCents } = require('../utils/money');

const isValidDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato AAAA-MM-DD').refine(isValidDate, 'Data inválida');

/** Valor monetário positivo -> centavos (inteiro). */
const positiveMoney = z
  .union([z.number(), z.string().min(1)])
  .transform((v, ctx) => {
    try {
      return toCents(v);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Valor monetário inválido' });
      return z.NEVER;
    }
  })
  .refine((c) => c > 0, 'O valor deve ser maior que zero')
  .refine((c) => c < 1e15, 'Valor muito alto');

/** Valor monetário que aceita zero ou negativo (ex.: saldo inicial). */
const anyMoney = z
  .union([z.number(), z.string().min(1)])
  .transform((v, ctx) => {
    try {
      return toCents(v);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Valor monetário inválido' });
      return z.NEVER;
    }
  });

const id = z.coerce.number().int().positive();
const idParams = z.object({ id });

const optionalText = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato #RRGGBB');

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const period = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

module.exports = { z, date, positiveMoney, anyMoney, id, idParams, optionalText, color, pagination, period };

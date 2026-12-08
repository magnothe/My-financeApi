const crypto = require('crypto');
const recurrenceService = require('../services/recurrenceService');
const AppError = require('../utils/AppError');

/** Endpoint chamado pelo Vercel Cron (Authorization: Bearer <CRON_SECRET>). */
function assertCron(req) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.authorization || '';
  const expected = `Bearer ${secret}`;
  const ok = secret && header.length === expected.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
  if (!ok) throw AppError.unauthorized('Não autorizado.');
}

module.exports = {
  async recurrences(req, res) {
    assertCron(req);
    res.json(await recurrenceService.generateDue());
  },
};

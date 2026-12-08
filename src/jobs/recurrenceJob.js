const recurrenceService = require('../services/recurrenceService');

const SIX_HOURS = 6 * 60 * 60 * 1000;

/**
 * Gera as despesas recorrentes (RN040) ao iniciar o servidor e a cada 6 horas.
 * Em ambientes serverless (Vercel) o mesmo trabalho roda pelo Vercel Cron em /api/jobs/recurrences.
 */
function startRecurrenceJob() {
  const run = async () => {
    try {
      const r = await recurrenceService.generateDue();
      if (r.created) console.log(`[recorrências] ${r.created} lançamento(s) gerado(s) em ${r.processed} recorrência(s)`);
    } catch (err) {
      console.error('[recorrências] falha ao gerar:', err.message);
    }
  };
  run();
  return setInterval(run, SIX_HOURS).unref();
}

module.exports = { startRecurrenceJob };

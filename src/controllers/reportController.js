const reportService = require('../services/reportService');

module.exports = {
  async income(req, res) { res.json(await reportService.transactionsReport(req.userId, 'income', req.valid.query)); },
  async expenses(req, res) { res.json(await reportService.transactionsReport(req.userId, 'expense', req.valid.query)); },
  async cashFlow(req, res) { res.json(await reportService.cashFlow(req.userId, req.valid.query)); },
  async goals(req, res) { res.json(await reportService.goals(req.userId)); },
  async creditCards(req, res) { res.json(await reportService.creditCards(req.userId, req.valid.query)); },
  async exportCsv(req, res) {
    const { csv, filename } = await reportService.exportCsv(req.userId, req.valid.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  },
};

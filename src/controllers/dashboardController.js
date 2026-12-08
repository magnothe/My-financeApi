const dashboardService = require('../services/dashboardService');

module.exports = {
  async summary(req, res) { res.json(await dashboardService.summary(req.userId, req.valid.query)); },
  async cashFlow(req, res) { res.json(await dashboardService.cashFlow(req.userId, req.valid.query)); },
  async expensesByCategory(req, res) { res.json(await dashboardService.expensesByCategory(req.userId, req.valid.query)); },
  async monthlyComparison(req, res) { res.json(await dashboardService.monthlyComparison(req.userId, req.valid.query)); },
  async recentTransactions(req, res) { res.json(await dashboardService.recentTransactions(req.userId)); },
  async upcoming(req, res) { res.json(await dashboardService.upcoming(req.userId)); },
  async overview(req, res) { res.json(await dashboardService.overview(req.userId, req.valid.query)); },
};

const budgetService = require('../services/budgetService');

module.exports = {
  async list(req, res) { res.json(await budgetService.list(req.userId)); },
  async get(req, res) { res.json(await budgetService.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await budgetService.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await budgetService.update(req.userId, req.valid.params.id, req.valid.body)); },
  async remove(req, res) { res.json(await budgetService.remove(req.userId, req.valid.params.id)); },
  async progress(req, res) { res.json(await budgetService.progress(req.userId, req.valid.params.id)); },
};

const transactionService = require('../services/transactionService');

module.exports = {
  async list(req, res) { res.json(await transactionService.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await transactionService.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await transactionService.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await transactionService.update(req.userId, req.valid.params.id, req.valid.body)); },
  async remove(req, res) { res.json(await transactionService.remove(req.userId, req.valid.params.id, req.valid.query)); },
  async pay(req, res) { res.json(await transactionService.settle(req.userId, req.valid.params.id, 'expense', req.valid.body)); },
  async receive(req, res) { res.json(await transactionService.settle(req.userId, req.valid.params.id, 'income', req.valid.body)); },
};

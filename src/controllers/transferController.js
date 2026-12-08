const transferService = require('../services/transferService');

module.exports = {
  async list(req, res) { res.json(await transferService.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await transferService.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await transferService.create(req.userId, req.valid.body)); },
  async cancel(req, res) { res.json(await transferService.cancel(req.userId, req.valid.params.id)); },
};

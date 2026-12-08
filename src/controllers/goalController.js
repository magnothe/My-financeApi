const goalService = require('../services/goalService');

module.exports = {
  async list(req, res) { res.json(await goalService.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await goalService.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await goalService.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await goalService.update(req.userId, req.valid.params.id, req.valid.body)); },
  async archive(req, res) { res.json(await goalService.archive(req.userId, req.valid.params.id)); },
  async contribute(req, res) { res.status(201).json(await goalService.addContribution(req.userId, req.valid.params.id, req.valid.body)); },
  async history(req, res) { res.json(await goalService.history(req.userId, req.valid.params.id)); },
};

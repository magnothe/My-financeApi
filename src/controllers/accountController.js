const accountService = require('../services/accountService');

module.exports = {
  async list(req, res) { res.json(await accountService.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await accountService.get(req.userId, req.valid.params.id)); },
  async balance(req, res) { res.json(await accountService.balance(req.userId, req.valid.params.id)); },
  async movements(req, res) { res.json(await accountService.movements(req.userId, req.valid.params.id, req.valid.query)); },
  async create(req, res) { res.status(201).json(await accountService.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await accountService.update(req.userId, req.valid.params.id, req.valid.body)); },
  async remove(req, res) { res.json(await accountService.remove(req.userId, req.valid.params.id)); },
};

const svc = require('../services/recurrenceService');

module.exports = {
  async list(req, res) { res.json(await svc.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await svc.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await svc.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await svc.update(req.userId, req.valid.params.id, req.valid.body)); },
  async pause(req, res) { res.json(await svc.pause(req.userId, req.valid.params.id)); },
  async resume(req, res) { res.json(await svc.resume(req.userId, req.valid.params.id)); },
  async end(req, res) { res.json(await svc.end(req.userId, req.valid.params.id)); },
};

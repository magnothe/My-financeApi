const categoryService = require('../services/categoryService');

module.exports = {
  async list(req, res) { res.json(await categoryService.list(req.userId, req.valid.query)); },
  async create(req, res) { res.status(201).json(await categoryService.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await categoryService.update(req.userId, req.valid.params.id, req.valid.body)); },
  async remove(req, res) { res.json(await categoryService.remove(req.userId, req.valid.params.id)); },
};

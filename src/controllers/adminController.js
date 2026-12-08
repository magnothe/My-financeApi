const adminService = require('../services/adminService');

module.exports = {
  async stats(req, res) { res.json(await adminService.stats()); },
  async listUsers(req, res) { res.json(await adminService.listUsers(req.valid.query)); },
  async getUser(req, res) { res.json(await adminService.getUser(req.valid.params.id)); },
  async updateUserStatus(req, res) { res.json(await adminService.updateUserStatus(req.userId, req.valid.params.id, req.valid.body.status)); },
  async listCategories(req, res) { res.json(await adminService.listDefaultCategories()); },
  async createCategory(req, res) { res.status(201).json(await adminService.createDefaultCategory(req.valid.body)); },
  async updateCategory(req, res) { res.json(await adminService.updateDefaultCategory(req.valid.params.id, req.valid.body)); },
  async removeCategory(req, res) { res.json(await adminService.removeDefaultCategory(req.valid.params.id)); },
};

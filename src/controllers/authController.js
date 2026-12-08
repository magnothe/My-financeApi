const authService = require('../services/authService');

module.exports = {
  async register(req, res) { res.status(201).json(await authService.register(req.valid.body)); },
  async login(req, res) { res.json(await authService.login(req.valid.body)); },
  async forgotPassword(req, res) { res.json(await authService.forgotPassword(req.valid.body)); },
  async resetPassword(req, res) { res.json(await authService.resetPassword(req.valid.body)); },
  async me(req, res) { res.json(req.user); },
};

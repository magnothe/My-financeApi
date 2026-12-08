const userService = require('../services/userService');

module.exports = {
  async profile(req, res) { res.json(req.user); },
  async updateProfile(req, res) { res.json(await userService.updateProfile(req.user, req.valid.body)); },
  async changePassword(req, res) { res.json(await userService.changePassword(req.user, req.valid.body)); },
  async deleteAccount(req, res) { res.json(await userService.deleteAccount(req.user, req.valid.body)); },
};

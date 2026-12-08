const svc = require('../services/creditCardService');

module.exports = {
  async list(req, res) { res.json(await svc.list(req.userId, req.valid.query)); },
  async get(req, res) { res.json(await svc.get(req.userId, req.valid.params.id)); },
  async create(req, res) { res.status(201).json(await svc.create(req.userId, req.valid.body)); },
  async update(req, res) { res.json(await svc.update(req.userId, req.valid.params.id, req.valid.body)); },
  async remove(req, res) { res.json(await svc.remove(req.userId, req.valid.params.id)); },
  async invoices(req, res) { res.json(await svc.listInvoices(req.userId, req.valid.params.id)); },
  async allInvoices(req, res) { res.json(await svc.listAllInvoices(req.userId, req.valid.query)); },
  async invoice(req, res) { res.json(await svc.getInvoice(req.userId, req.valid.params.id)); },
  async payInvoice(req, res) { res.json(await svc.payInvoice(req.userId, req.valid.params.id, req.valid.body)); },
  async purchases(req, res) { res.json(await svc.listPurchases(req.userId, req.valid.query)); },
  async purchase(req, res) { res.json(await svc.getPurchase(req.userId, req.valid.params.id)); },
  async installments(req, res) { res.json(await svc.listInstallments(req.userId, req.valid.params.id)); },
  async createPurchase(req, res) { res.status(201).json(await svc.createPurchase(req.userId, req.valid.body)); },
  async cancelPurchase(req, res) { res.json(await svc.cancelPurchase(req.userId, req.valid.params.id)); },
};

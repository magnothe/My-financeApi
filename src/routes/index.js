const { Router } = require('express');
const v = require('../middlewares/validate');
const { authenticate, requireRole } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimit');
const { idParams, period, pagination, z } = require('../validators/common');
const authV = require('../validators/auth');
const accountV = require('../validators/accounts');
const categoryV = require('../validators/categories');
const txV = require('../validators/transactions');
const transferV = require('../validators/transfers');
const goalV = require('../validators/goals');
const budgetV = require('../validators/budgets');
const reportV = require('../validators/reports');
const adminV = require('../validators/admin');
const cardV = require('../validators/creditCards');
const recV = require('../validators/recurrences');

const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const accounts = require('../controllers/accountController');
const categories = require('../controllers/categoryController');
const transactions = require('../controllers/transactionController');
const transfers = require('../controllers/transferController');
const goals = require('../controllers/goalController');
const budgets = require('../controllers/budgetController');
const dashboard = require('../controllers/dashboardController');
const reports = require('../controllers/reportController');
const admin = require('../controllers/adminController');
const cards = require('../controllers/creditCardController');
const recurrences = require('../controllers/recurrenceController');
const jobs = require('../controllers/jobController');

const router = Router();
const byId = v({ params: idParams });
const dashboardQuery = v({ query: period.extend({ months: z.coerce.number().int().min(1).max(24).optional() }) });

router.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// ---------- Autenticação (pública, com rate limit) ----------
router.post('/auth/register', authLimiter, v({ body: authV.register }), auth.register);
router.post('/auth/login', authLimiter, v({ body: authV.login }), auth.login);
router.post('/auth/forgot-password', authLimiter, v({ body: authV.forgotPassword }), auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, v({ body: authV.resetPassword }), auth.resetPassword);

// ---------- Jobs agendados (Vercel Cron / cron externo), protegidos por CRON_SECRET ----------
router.get('/jobs/recurrences', jobs.recurrences);

// ---------- A partir daqui tudo exige JWT (RN005) ----------
router.use(authenticate);

router.get('/auth/me', auth.me);

router.get('/users/profile', users.profile);
router.put('/users/profile', v({ body: authV.updateProfile }), users.updateProfile);
router.put('/users/password', authLimiter, v({ body: authV.changePassword }), users.changePassword);
router.delete('/users/account', authLimiter, v({ body: authV.deleteAccount }), users.deleteAccount);

router.get('/dashboard/summary', dashboardQuery, dashboard.summary);
router.get('/dashboard/cash-flow', dashboardQuery, dashboard.cashFlow);
router.get('/dashboard/expenses-by-category', dashboardQuery, dashboard.expensesByCategory);
router.get('/dashboard/monthly-comparison', dashboardQuery, dashboard.monthlyComparison);
router.get('/dashboard/recent-transactions', dashboard.recentTransactions);
router.get('/dashboard/upcoming', dashboard.upcoming);
router.get('/dashboard/overview', dashboardQuery, dashboard.overview);

router.get('/accounts', v({ query: accountV.list }), accounts.list);
router.post('/accounts', v({ body: accountV.create }), accounts.create);
router.get('/accounts/:id', byId, accounts.get);
router.put('/accounts/:id', v({ params: idParams, body: accountV.update }), accounts.update);
router.delete('/accounts/:id', byId, accounts.remove);
router.get('/accounts/:id/balance', byId, accounts.balance);
router.get('/accounts/:id/movements', v({ params: idParams, query: z.object(pagination) }), accounts.movements);

router.get('/categories', v({ query: categoryV.list }), categories.list);
router.post('/categories', v({ body: categoryV.create }), categories.create);
router.put('/categories/:id', v({ params: idParams, body: categoryV.update }), categories.update);
router.delete('/categories/:id', byId, categories.remove);

router.get('/transactions', v({ query: txV.list }), transactions.list);
router.post('/transactions', v({ body: txV.create }), transactions.create);
router.get('/transactions/:id', byId, transactions.get);
router.put('/transactions/:id', v({ params: idParams, body: txV.update }), transactions.update);
router.delete('/transactions/:id', v({ params: idParams, query: txV.remove }), transactions.remove);
router.patch('/transactions/:id/pay', v({ params: idParams, body: txV.settle }), transactions.pay);
router.patch('/transactions/:id/receive', v({ params: idParams, body: txV.settle }), transactions.receive);

router.get('/transfers', v({ query: transferV.list }), transfers.list);
router.post('/transfers', v({ body: transferV.create }), transfers.create);
router.get('/transfers/:id', byId, transfers.get);
router.delete('/transfers/:id', byId, transfers.cancel);

router.get('/goals', v({ query: goalV.list }), goals.list);
router.post('/goals', v({ body: goalV.create }), goals.create);
router.get('/goals/:id', byId, goals.get);
router.put('/goals/:id', v({ params: idParams, body: goalV.update }), goals.update);
router.delete('/goals/:id', byId, goals.archive);
router.post('/goals/:id/contributions', v({ params: idParams, body: goalV.contribution }), goals.contribute);
router.get('/goals/:id/history', byId, goals.history);

router.get('/budgets', budgets.list);
router.post('/budgets', v({ body: budgetV.create }), budgets.create);
router.get('/budgets/:id', byId, budgets.get);
router.put('/budgets/:id', v({ params: idParams, body: budgetV.update }), budgets.update);
router.delete('/budgets/:id', byId, budgets.remove);
router.get('/budgets/:id/progress', byId, budgets.progress);

router.get('/recurrences', v({ query: recV.list }), recurrences.list);
router.post('/recurrences', v({ body: recV.create }), recurrences.create);
router.get('/recurrences/:id', byId, recurrences.get);
router.put('/recurrences/:id', v({ params: idParams, body: recV.update }), recurrences.update);
router.patch('/recurrences/:id/pause', byId, recurrences.pause);
router.patch('/recurrences/:id/resume', byId, recurrences.resume);
router.delete('/recurrences/:id', byId, recurrences.end);

router.get('/credit-cards', v({ query: cardV.list }), cards.list);
router.post('/credit-cards', v({ body: cardV.create }), cards.create);
router.get('/credit-cards/:id', byId, cards.get);
router.put('/credit-cards/:id', v({ params: idParams, body: cardV.update }), cards.update);
router.delete('/credit-cards/:id', byId, cards.remove);
router.get('/credit-cards/:id/invoices', byId, cards.invoices);

router.get('/invoices', v({ query: cardV.listInvoices }), cards.allInvoices);
router.get('/invoices/:id', byId, cards.invoice);
router.patch('/invoices/:id/pay', v({ params: idParams, body: cardV.payInvoice }), cards.payInvoice);

router.get('/purchases', v({ query: cardV.listPurchases }), cards.purchases);
router.post('/purchases', v({ body: cardV.createPurchase }), cards.createPurchase);
router.get('/purchases/:id', byId, cards.purchase);
router.get('/purchases/:id/installments', byId, cards.installments);
router.delete('/purchases/:id', byId, cards.cancelPurchase);

router.get('/reports/income', v({ query: reportV.filters }), reports.income);
router.get('/reports/expenses', v({ query: reportV.filters }), reports.expenses);
router.get('/reports/cash-flow', v({ query: reportV.filters }), reports.cashFlow);
router.get('/reports/goals', reports.goals);
router.get('/reports/credit-cards', v({ query: reportV.filters }), reports.creditCards);
router.get('/reports/export/csv', v({ query: reportV.exportCsv }), reports.exportCsv);

// ---------- Administração ----------
const adminRouter = Router();
adminRouter.use(requireRole('admin'));
adminRouter.get('/stats', admin.stats);
adminRouter.get('/users', v({ query: adminV.listUsers }), admin.listUsers);
adminRouter.get('/users/:id', byId, admin.getUser);
adminRouter.patch('/users/:id/status', v({ params: idParams, body: adminV.updateStatus }), admin.updateUserStatus);
adminRouter.get('/categories', admin.listCategories);
adminRouter.post('/categories', v({ body: categoryV.create }), admin.createCategory);
adminRouter.put('/categories/:id', v({ params: idParams, body: categoryV.update }), admin.updateCategory);
adminRouter.delete('/categories/:id', byId, admin.removeCategory);
router.use('/admin', adminRouter);

module.exports = router;

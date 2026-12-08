const { z, date, id } = require('./common');

const filters = z.object({
  start_date: date.optional(),
  end_date: date.optional(),
  category_id: id.optional(),
  account_id: id.optional(),
  status: z.enum(['pending', 'paid', 'received', 'overdue']).optional(),
});

const exportCsv = filters.extend({ type: z.enum(['income', 'expense', 'all']).default('all') });

module.exports = { filters, exportCsv };

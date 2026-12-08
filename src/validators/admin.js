const { z, pagination } = require('./common');

const listUsers = z.object({
  ...pagination,
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const updateStatus = z.object({ status: z.enum(['active', 'inactive']) });

module.exports = { listUsers, updateStatus };

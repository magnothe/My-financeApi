'use strict';
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');

module.exports = {
  async up(queryInterface) {
    const email = (process.env.ADMIN_EMAIL || 'admin@myfinance.com').toLowerCase();
    const [rows] = await queryInterface.sequelize.query('SELECT id FROM users WHERE LOWER(email) = :email', { replacements: { email } });
    if (rows.length) return;
    const now = new Date();
    await queryInterface.bulkInsert('users', [{
      name: process.env.ADMIN_NAME || 'Administrador',
      email,
      password: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@12345', 10),
      role: 'admin',
      status: 'active',
      created_at: now,
      updated_at: now,
    }]);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: (process.env.ADMIN_EMAIL || 'admin@myfinance.com').toLowerCase() });
  },
};

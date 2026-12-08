/**
 * Envia um e-mail de teste de recuperação de senha usando as variáveis SMTP do .env.
 *   node scripts/test-email.js destinatario@exemplo.com
 */
require('dotenv').config({ quiet: true });
const mailService = require('../src/services/mailService');

const to = process.argv[2] || process.env.SMTP_USER;

(async () => {
  if (!mailService.isConfigured()) {
    console.error('SMTP não configurado: preencha SMTP_HOST, SMTP_USER e SMTP_PASS no .env');
    process.exit(1);
  }
  const url = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/redefinir-senha?token=exemplo-de-teste`;
  const { sent } = await mailService.sendPasswordReset({ name: 'Teste MyFinance', email: to }, url);
  console.log(sent ? `✔ E-mail de teste enviado para ${to}` : 'Não enviado');
})().catch((err) => {
  console.error('✖ Falha ao enviar:', err.message);
  if (/Invalid login|Username and Password not accepted|535/i.test(err.message)) {
    console.error('  → Confira o endereço e use uma SENHA DE APP (não a senha normal do Gmail).');
  }
  process.exit(1);
});

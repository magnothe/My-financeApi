const nodemailer = require('nodemailer');
const { isProduction } = require('../config/env');

let transporter;

/** SMTP configurado via variáveis de ambiente (Gmail, Resend, Brevo, Mailtrap...). */
function isConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      // Senhas de app do Gmail são exibidas com espaços ("abcd efgh ijkl mnop"): removemos
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS.replace(/\s+/g, '') },
    });
  }
  return transporter;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layout(title, body) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f1fa;font-family:Arial,Helvetica,sans-serif;color:#17122b">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">
      <tr><td style="background:linear-gradient(150deg,#2a0975,#6a1bf0);background-color:#4a0fc2;padding:28px;color:#fff;font-size:20px;font-weight:bold">MyFinance</td></tr>
      <tr><td style="padding:28px">
        <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
        ${body}
      </td></tr>
      <tr><td style="padding:16px 28px;background:#f7f5fd;color:#9f9ab6;font-size:12px">Sua vida financeira organizada em um só lugar.</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

async function send({ to, subject, html, text }) {
  if (!isConfigured()) {
    console.info(`[e-mail] SMTP não configurado — mensagem para ${to} não enviada: "${subject}"\n${text}`);
    return { sent: false };
  }
  await getTransporter().sendMail({
    // No Gmail o remetente precisa ser o próprio endereço autenticado (ou um alias verificado)
    from: process.env.MAIL_FROM || `MyFinance <${process.env.SMTP_USER}>`,
    to, subject, html, text,
  });
  return { sent: true };
}

function sendPasswordReset(user, resetUrl) {
  const name = escapeHtml(user.name.split(' ')[0]);
  return send({
    to: user.email,
    subject: 'Redefinição de senha — MyFinance',
    text: `Olá, ${user.name}!\n\nRecebemos um pedido para redefinir sua senha. Acesse o link abaixo (válido por 1 hora):\n${resetUrl}\n\nSe você não fez esse pedido, ignore este e-mail.`,
    html: layout('Redefinir sua senha', `
      <p style="line-height:1.6">Olá, ${name}! Recebemos um pedido para redefinir a senha da sua conta.</p>
      <p style="margin:24px 0"><a href="${escapeHtml(resetUrl)}" style="background:#6a1bf0;color:#fff;text-decoration:none;padding:14px 24px;border-radius:12px;font-weight:bold;display:inline-block">Criar nova senha</a></p>
      <p style="color:#625d7d;font-size:13px;line-height:1.6">O link vale por 1 hora e só pode ser usado uma vez. Se você não fez esse pedido, ignore este e-mail — sua senha continua a mesma.</p>`),
  });
}

module.exports = { send, sendPasswordReset, isConfigured, isProduction };

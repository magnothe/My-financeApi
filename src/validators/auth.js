const { z, date, optionalText } = require('./common');

const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')).pipe(z.string().max(160));
const password = z.string().min(8, 'A senha deve ter no mínimo 8 caracteres').max(72, 'A senha deve ter no máximo 72 caracteres'); // RN002

const register = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(120),
  email,
  password,
  phone: optionalText(20),
  birth_date: date.optional().nullable(),
});

const login = z.object({ email, password: z.string().min(1, 'Informe a senha') });
const forgotPassword = z.object({ email });
const resetPassword = z.object({ token: z.string().min(20), password });

const updateProfile = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: email.optional(),
  phone: optionalText(20),
  birth_date: date.optional().nullable(),
});

const changePassword = z.object({ current_password: z.string().min(1), new_password: password });
const deleteAccount = z.object({ password: z.string().min(1, 'Confirme sua senha') });

module.exports = { register, login, forgotPassword, resetPassword, updateProfile, changePassword, deleteAccount };

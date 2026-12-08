/**
 * Integração: cartões, compras parceladas, faturas e recorrências (RN040-RN057).
 *   RUN_INTEGRATION=true DATABASE_URL=postgres://.../myfinance_test npm test
 */
const request = require('supertest');

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthsAgo = (n, day) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() - n, day)); };

run('Integração: cartões, faturas e recorrências', () => {
  let app; let sequelize; let token; let account; let category; let card;
  const api = () => request(app);
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const balance = async () => (await api().get(`/api/accounts/${account.id}/balance`).set(auth())).body.balance;

  beforeAll(async () => {
    app = require('../src/app');
    ({ sequelize } = require('../src/models'));
    const reg = await api().post('/api/auth/register').send({ name: 'Carla Cartão', email: `carla${Date.now()}@t.com`, password: 'senha12345' });
    token = reg.body.token;
    account = (await api().post('/api/accounts').set(auth()).send({ name: 'Corrente', type: 'checking', initial_balance: 5000 })).body;
    category = (await api().get('/api/categories?type=expense').set(auth())).body[0];
    card = (await api().post('/api/credit-cards').set(auth()).send({
      name: 'Roxinho', credit_limit: 3000, closing_day: 5, due_day: 15, account_id: account.id, last_digits: '1234',
    })).body;
  });

  afterAll(async () => { await sequelize?.close(); });

  test('RN045/RN046: limite > 0 e dias válidos', async () => {
    await api().post('/api/credit-cards').set(auth()).send({ name: 'X', credit_limit: 0, closing_day: 5, due_day: 15, account_id: account.id }).expect(422);
    await api().post('/api/credit-cards').set(auth()).send({ name: 'X', credit_limit: 100, closing_day: 32, due_day: 15, account_id: account.id }).expect(422);
  });

  let purchase;
  test('RN054/RN055: R$ 1.000 em 3x gera parcelas com soma exata em faturas consecutivas', async () => {
    const res = await api().post('/api/purchases').set(auth()).send({
      credit_card_id: card.id, category_id: category.id, description: 'Notebook', total_amount: 1000, installments_count: 3, purchase_date: monthsAgo(2, 3),
    });
    expect(res.status).toBe(201);
    purchase = res.body;
    const inst = (await api().get(`/api/purchases/${purchase.id}/installments`).set(auth())).body;
    expect(inst.map((i) => i.amount)).toEqual([333.34, 333.33, 333.33]);
    const invoiceIds = new Set(inst.map((i) => i.invoice_id));
    expect(invoiceIds.size).toBe(3);
  });

  test('RN049: limite disponível desconta o comprometido e bloqueia compra acima do limite', async () => {
    const c = (await api().get(`/api/credit-cards/${card.id}`).set(auth())).body;
    expect(c.available_limit).toBe(2000);
    await api().post('/api/purchases').set(auth()).send({
      credit_card_id: card.id, category_id: category.id, description: 'TV', total_amount: 2500, purchase_date: monthsAgo(0, 1),
    }).expect(400);
  });

  test('RN050/RN051: pagar fatura sai da conta uma vez e não duplica a despesa', async () => {
    const invoices = (await api().get(`/api/credit-cards/${card.id}/invoices`).set(auth())).body;
    const closed = invoices.find((i) => ['closed', 'overdue'].includes(i.effective_status) && i.total_amount > 0);
    expect(closed).toBeDefined();

    const [y, m] = closed.due_date.split('-').map(Number);
    const before = (await api().get(`/api/dashboard/summary?month=${m}&year=${y}`).set(auth())).body;

    const [a, b] = await Promise.all([
      api().patch(`/api/invoices/${closed.id}/pay`).set(auth()).send({ payment_date: closed.due_date }),
      api().patch(`/api/invoices/${closed.id}/pay`).set(auth()).send({ payment_date: closed.due_date }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await balance()).toBe(5000 - closed.total_amount);

    const after = (await api().get(`/api/dashboard/summary?month=${m}&year=${y}`).set(auth())).body;
    // A despesa (parcela) já estava prevista; o pagamento só a realiza — o total previsto não muda
    expect(after.expense.forecast).toBe(before.expense.forecast);
    expect(after.expense.paid).toBeCloseTo(before.expense.paid + closed.total_amount, 2);
  });

  test('fatura aberta não pode ser paga', async () => {
    const invoices = (await api().get(`/api/credit-cards/${card.id}/invoices`).set(auth())).body;
    const open = invoices.find((i) => i.effective_status === 'open');
    await api().patch(`/api/invoices/${open.id}/pay`).set(auth()).send({}).expect(400);
  });

  test('RN057: cancelar compra libera o limite e preserva parcelas pagas', async () => {
    const res = await api().delete(`/api/purchases/${purchase.id}`).set(auth());
    expect(res.status).toBe(200);
    const inst = (await api().get(`/api/purchases/${purchase.id}/installments`).set(auth())).body;
    expect(inst.filter((i) => i.status === 'paid').length).toBeGreaterThanOrEqual(1);
    expect(inst.filter((i) => i.status === 'pending').length).toBe(0);
    const c = (await api().get(`/api/credit-cards/${card.id}`).set(auth())).body;
    expect(c.available_limit).toBe(3000);
  });

  test('RN040/RN041: recorrência gera ocorrências sem duplicar', async () => {
    const rec = (await api().post('/api/recurrences').set(auth()).send({
      description: 'Internet', amount: 99.9, category_id: category.id, account_id: account.id, frequency: 'monthly', start_date: monthsAgo(2, 10), due_day: 10,
    })).body;
    expect(rec.history.length).toBeGreaterThanOrEqual(3);
    // gerar de novo não duplica
    await api().get('/api/recurrences').set(auth());
    await api().get('/api/dashboard/summary').set(auth());
    const again = (await api().get(`/api/recurrences/${rec.id}`).set(auth())).body;
    expect(again.history.length).toBe(rec.history.length);
    const dates = again.history.map((h) => h.competence_date);
    expect(new Set(dates).size).toBe(dates.length);

    // RN043: pausar mantém histórico
    const paused = (await api().patch(`/api/recurrences/${rec.id}/pause`).set(auth())).body;
    expect(paused.status).toBe('paused');
    expect(paused.history.length).toBe(rec.history.length);

    // RN044: alterar valor também nas pendentes futuras
    await api().patch(`/api/recurrences/${rec.id}/resume`).set(auth()).expect(200);
    const upd = (await api().put(`/api/recurrences/${rec.id}`).set(auth()).send({ amount: 120, apply_to: 'future_and_pending' })).body;
    expect(upd.amount).toBe(120);
  });
});

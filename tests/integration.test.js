/**
 * Testes de integração das regras financeiras. Precisam de um PostgreSQL com as migrations aplicadas:
 *   RUN_INTEGRATION=true DATABASE_URL=postgres://.../myfinance_test npm test
 */
const request = require('supertest');

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

run('Integração: regras de negócio financeiras', () => {
  let app; let sequelize;
  const uniq = Date.now();
  const api = () => request(app);
  let tokenA; let tokenB; let checking; let savings; let expenseCat; let incomeCat;

  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  const balanceOf = async (id) => (await api().get(`/api/accounts/${id}/balance`).set(auth(tokenA))).body.balance;

  beforeAll(async () => {
    app = require('../src/app');
    ({ sequelize } = require('../src/models'));
    const regA = await api().post('/api/auth/register').send({ name: 'Ana Teste', email: `ana${uniq}@t.com`, password: 'senha12345' });
    const regB = await api().post('/api/auth/register').send({ name: 'Bruno Teste', email: `bruno${uniq}@t.com`, password: 'senha12345' });
    tokenA = regA.body.token; tokenB = regB.body.token;

    checking = (await api().post('/api/accounts').set(auth(tokenA)).send({ name: 'Corrente', type: 'checking', initial_balance: 1000 })).body;
    savings = (await api().post('/api/accounts').set(auth(tokenA)).send({ name: 'Poupança', type: 'savings', initial_balance: '500.00' })).body;
    const cats = (await api().get('/api/categories').set(auth(tokenA))).body;
    expenseCat = cats.find((c) => c.type === 'expense');
    incomeCat = cats.find((c) => c.type === 'income');
  });

  afterAll(async () => { await sequelize?.close(); });

  test('RN001: e-mail único', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Ana', email: `ANA${uniq}@t.com`, password: 'senha12345' });
    expect(res.status).toBe(409);
  });

  test('RN034/RN035/RN039: despesa pendente não altera saldo; paga altera uma única vez', async () => {
    const tx = (await api().post('/api/transactions').set(auth(tokenA)).send({
      type: 'expense', description: 'Mercado', amount: 150.35, category_id: expenseCat.id, account_id: checking.id, competence_date: '2026-12-01',
    })).body;
    expect(tx.status).toBe('pending');
    expect(await balanceOf(checking.id)).toBe(1000);

    const [a, b] = await Promise.all([
      api().patch(`/api/transactions/${tx.id}/pay`).set(auth(tokenA)).send({ payment_date: '2026-12-02' }),
      api().patch(`/api/transactions/${tx.id}/pay`).set(auth(tokenA)).send({ payment_date: '2026-12-02' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await balanceOf(checking.id)).toBe(849.65);

    // RN038: cancelar despesa paga estorna
    const del = await api().delete(`/api/transactions/${tx.id}`).set(auth(tokenA));
    expect(del.body.action).toBe('cancelled');
    expect(await balanceOf(checking.id)).toBe(1000);
  });

  test('RN025/RN033: categoria do tipo errado é rejeitada', async () => {
    const res = await api().post('/api/transactions').set(auth(tokenA)).send({
      type: 'income', description: 'Salário', amount: 10, category_id: expenseCat.id, account_id: checking.id, competence_date: '2026-12-01',
    });
    expect(res.status).toBe(400);
  });

  test('RN028: receita criada já recebida entra no saldo', async () => {
    await api().post('/api/transactions').set(auth(tokenA)).send({
      type: 'income', description: 'Salário', amount: '2000', category_id: incomeCat.id, account_id: checking.id,
      competence_date: '2026-12-05', status: 'received', payment_date: '2026-12-05',
    }).expect(201);
    expect(await balanceOf(checking.id)).toBe(3000);
  });

  test('RN060-RN062: transferência move saldo sem virar receita/despesa', async () => {
    const before = (await api().get('/api/dashboard/summary?month=12&year=2026').set(auth(tokenA))).body;
    const tr = await api().post('/api/transfers').set(auth(tokenA)).send({
      source_account_id: checking.id, destination_account_id: savings.id, amount: 300, transfer_date: '2026-12-06',
    });
    expect(tr.status).toBe(201);
    expect(await balanceOf(checking.id)).toBe(2700);
    expect(await balanceOf(savings.id)).toBe(800);
    const after = (await api().get('/api/dashboard/summary?month=12&year=2026').set(auth(tokenA))).body;
    expect(after.income).toEqual(before.income);
    expect(after.expense).toEqual(before.expense);
    expect(after.total_balance).toBe(before.total_balance);

    await api().delete(`/api/transfers/${tr.body.id}`).set(auth(tokenA)).expect(200);
    expect(await balanceOf(checking.id)).toBe(3000);
  });

  test('RN006: usuário não acessa dados de outro usuário', async () => {
    await api().get(`/api/accounts/${checking.id}`).set(auth(tokenB)).expect(404);
    const list = (await api().get('/api/transactions').set(auth(tokenB))).body;
    expect(list.meta.total).toBe(0);
  });

  test('RN016: conta com histórico é desativada, não excluída', async () => {
    const res = await api().delete(`/api/accounts/${checking.id}`).set(auth(tokenA));
    expect(res.body.action).toBe('deactivated');
    await api().put(`/api/accounts/${checking.id}`).set(auth(tokenA)).send({ status: 'active' }).expect(200);
  });

  test('RN066/RN067: meta concluída ao atingir o alvo; retirada maior que o acumulado é bloqueada', async () => {
    const goal = (await api().post('/api/goals').set(auth(tokenA)).send({ name: 'Notebook', target_amount: 1000 })).body;
    await api().post(`/api/goals/${goal.id}/contributions`).set(auth(tokenA)).send({ type: 'withdraw', amount: 1 }).expect(400);
    const done = (await api().post(`/api/goals/${goal.id}/contributions`).set(auth(tokenA)).send({ type: 'deposit', amount: 1200 })).body;
    expect(done.status).toBe('completed');
    expect(done.progress_display).toBe(100);
  });

  test('RN020: categoria padrão não pode ser alterada pelo usuário', async () => {
    await api().put(`/api/categories/${expenseCat.id}`).set(auth(tokenA)).send({ name: 'Hack' }).expect(403);
  });

  test('administração exige perfil admin', async () => {
    await api().get('/api/admin/users').set(auth(tokenA)).expect(403);
  });
});

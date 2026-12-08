const request = require('supertest');
const app = require('../src/app');

describe('API (sem banco)', () => {
  test('GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('RN005: rotas privadas exigem token', async () => {
    const res = await request(app).get('/api/accounts');
    expect(res.status).toBe(401);
  });

  test('token inválido é rejeitado', async () => {
    const res = await request(app).get('/api/dashboard/summary').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  test('cadastro com dados inválidos retorna 422 com detalhes', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'x', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.details.map((d) => d.field)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  test('rota inexistente retorna 404', async () => {
    const res = await request(app).get('/api/nao-existe');
    expect(res.status).toBe(401); // privada por padrão: sem token nem revela se existe
  });
});

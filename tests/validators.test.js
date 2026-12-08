const tx = require('../src/validators/transactions');
const transfers = require('../src/validators/transfers');
const auth = require('../src/validators/auth');

describe('validators', () => {
  const base = { type: 'expense', description: 'Aluguel', amount: '1500.50', category_id: 1, account_id: 1, competence_date: '2026-12-10' };

  test('converte valor para centavos', () => {
    expect(tx.create.parse(base).amount).toBe(150050);
  });

  test('RN032: valor deve ser maior que zero', () => {
    expect(() => tx.create.parse({ ...base, amount: 0 })).toThrow();
    expect(() => tx.create.parse({ ...base, amount: -10 })).toThrow();
  });

  test('RN031: descrição obrigatória', () => {
    expect(() => tx.create.parse({ ...base, description: '  ' })).toThrow();
  });

  test('data inválida é rejeitada', () => {
    expect(() => tx.create.parse({ ...base, competence_date: '2026-02-30' })).toThrow();
  });

  test('RN058: origem e destino devem ser diferentes', () => {
    expect(() => transfers.create.parse({ source_account_id: 1, destination_account_id: 1, amount: 10, transfer_date: '2026-12-01' })).toThrow();
  });

  test('RN002: senha com no mínimo 8 caracteres', () => {
    expect(() => auth.register.parse({ name: 'Ana', email: 'ana@x.com', password: '1234567' })).toThrow();
    expect(auth.register.parse({ name: 'Ana', email: 'ANA@X.com', password: '12345678' }).email).toBe('ana@x.com');
  });
});

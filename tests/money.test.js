const { toCents, centsToDecimal, centsToNumber, splitInstallments, percent } = require('../src/utils/money');

describe('utils/money', () => {
  test('converte strings decimais do banco para centavos sem erro de ponto flutuante', () => {
    expect(toCents('0.10') + toCents('0.20')).toBe(30);
    expect(toCents('1234.56')).toBe(123456);
    expect(toCents('-15.5')).toBe(-1550);
    expect(toCents('10')).toBe(1000);
    expect(toCents('19,90')).toBe(1990);
  });

  test('arredonda half-up na terceira casa decimal', () => {
    expect(toCents('1.005')).toBe(101);
    expect(toCents('1.004')).toBe(100);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  test('rejeita valores inválidos', () => {
    expect(() => toCents('abc')).toThrow();
    expect(() => toCents(NaN)).toThrow();
  });

  test('converte centavos de volta para decimal', () => {
    expect(centsToDecimal(123456)).toBe('1234.56');
    expect(centsToDecimal(5)).toBe('0.05');
    expect(centsToDecimal(-1550)).toBe('-15.50');
    expect(centsToNumber(12000)).toBe(120);
  });

  test('RN054: parcelas somam exatamente o total', () => {
    expect(splitInstallments(120000, 6)).toEqual([20000, 20000, 20000, 20000, 20000, 20000]);
    const parts = splitInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(() => splitInstallments(100, 0)).toThrow();
  });

  test('percentual', () => {
    expect(percent(8000, 10000)).toBe(80);
    expect(percent(1, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33.33);
  });
});

const s = require('../src/utils/schedule');

describe('utils/schedule — cartões', () => {
  test('RN048: compra até o fechamento entra na fatura do mês; depois, na seguinte', () => {
    expect(s.invoicePeriodFor('2026-03-10', 10)).toEqual({ year: 2026, month: 3 });
    expect(s.invoicePeriodFor('2026-03-11', 10)).toEqual({ year: 2026, month: 4 });
    expect(s.invoicePeriodFor('2026-12-20', 10)).toEqual({ year: 2027, month: 1 });
  });

  test('fechamento dia 31 em fevereiro usa o último dia do mês', () => {
    expect(s.invoicePeriodFor('2026-02-28', 31)).toEqual({ year: 2026, month: 2 });
    expect(s.invoiceDates({ year: 2026, month: 2 }, 31, 10)).toEqual({ closing_date: '2026-02-28', due_date: '2026-03-10' });
  });

  test('vencimento depois do fechamento cai no mesmo mês', () => {
    expect(s.invoiceDates({ year: 2026, month: 5 }, 3, 12)).toEqual({ closing_date: '2026-05-03', due_date: '2026-05-12' });
  });

  test('RN055: cada parcela vai para uma fatura consecutiva', () => {
    expect(s.installmentPeriods('2026-11-25', 20, 3)).toEqual([
      { year: 2026, month: 12 }, { year: 2027, month: 1 }, { year: 2027, month: 2 },
    ]);
  });
});

describe('utils/schedule — recorrências', () => {
  test('mensal mantém o dia de vencimento mesmo após meses curtos', () => {
    expect(s.nextOccurrence('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
    expect(s.nextOccurrence('2026-02-28', 'monthly', 31)).toBe('2026-03-31');
  });

  test('frequências', () => {
    expect(s.nextOccurrence('2026-12-28', 'weekly')).toBe('2027-01-04');
    expect(s.nextOccurrence('2026-01-10', 'bimonthly', 10)).toBe('2026-03-10');
    expect(s.nextOccurrence('2026-01-10', 'quarterly', 10)).toBe('2026-04-10');
    expect(s.nextOccurrence('2026-01-10', 'semiannual', 10)).toBe('2026-07-10');
    expect(s.nextOccurrence('2026-01-10', 'annual', 10)).toBe('2027-01-10');
  });

  test('primeira ocorrência respeita o dia de vencimento', () => {
    expect(s.firstOccurrence('2026-03-15', 'monthly', 10)).toBe('2026-04-10');
    expect(s.firstOccurrence('2026-03-05', 'monthly', 10)).toBe('2026-03-10');
    expect(s.firstOccurrence('2026-03-05', 'weekly')).toBe('2026-03-05');
  });

  test('RN042: próximas ocorrências param na data final', () => {
    const occ = s.upcomingOccurrences({ next_occurrence: '2026-01-05', frequency: 'monthly', due_day: 5, end_date: '2026-03-31' }, 10);
    expect(occ).toEqual(['2026-01-05', '2026-02-05', '2026-03-05']);
  });
});

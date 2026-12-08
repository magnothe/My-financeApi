/**
 * Regras de calendário de cartões e recorrências — funções puras (sem banco), cobertas por testes.
 */
const { addMonths, lastDayOfMonth, pad } = require('./date');

const toIso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d };
};

/** Dia ajustado ao tamanho do mês (ex.: dia 31 em fevereiro vira 28/29). */
const clampDay = (year, month, day) => Math.min(day, lastDayOfMonth(year, month));

/**
 * Datas de uma fatura de referência {year, month} (= mês em que ela FECHA).
 * O vencimento cai no mesmo mês se o dia de vencimento for depois do fechamento; senão no mês seguinte.
 */
function invoiceDates({ year, month }, closingDay, dueDay) {
  const closing = toIso(year, month, clampDay(year, month, closingDay));
  const duePeriod = dueDay > closingDay ? { year, month } : addMonths({ year, month }, 1);
  const due = toIso(duePeriod.year, duePeriod.month, clampDay(duePeriod.year, duePeriod.month, dueDay));
  return { closing_date: closing, due_date: due };
}

/**
 * RN047/RN048: em qual fatura cai uma compra.
 * Compras até o dia do fechamento entram na fatura do mês; depois dele, na fatura seguinte.
 */
function invoicePeriodFor(purchaseDate, closingDay) {
  const { year, month, day } = parse(purchaseDate);
  return day > clampDay(year, month, closingDay) ? addMonths({ year, month }, 1) : { year, month };
}

/** Fatura de cada parcela: a 1ª na fatura da compra, as demais nos meses seguintes (RN055). */
function installmentPeriods(purchaseDate, closingDay, count) {
  const first = invoicePeriodFor(purchaseDate, closingDay);
  return Array.from({ length: count }, (_, i) => addMonths(first, i));
}

const MONTH_STEP = { monthly: 1, bimonthly: 2, quarterly: 3, semiannual: 6, annual: 12 };

/** Primeira ocorrência de uma recorrência (>= data inicial). */
function firstOccurrence(startDate, frequency, dueDay) {
  if (frequency === 'weekly') return startDate;
  const { year, month, day } = parse(startDate);
  const target = dueDay || day;
  const candidate = toIso(year, month, clampDay(year, month, target));
  if (candidate >= startDate) return candidate;
  const next = addMonths({ year, month }, MONTH_STEP[frequency] ?? 1);
  return toIso(next.year, next.month, clampDay(next.year, next.month, target));
}

/** Próxima ocorrência após `current`. O dia de vencimento é mantido (sem "escorregar" após fevereiro). */
function nextOccurrence(current, frequency, dueDay) {
  const { year, month, day } = parse(current);
  if (frequency === 'weekly') {
    const d = new Date(Date.UTC(year, month - 1, day + 7));
    return d.toISOString().slice(0, 10);
  }
  const step = MONTH_STEP[frequency];
  if (!step) throw new RangeError(`Frequência inválida: ${frequency}`);
  const next = addMonths({ year, month }, step);
  return toIso(next.year, next.month, clampDay(next.year, next.month, dueDay || day));
}

/** Lista as próximas N ocorrências a partir de `from` respeitando a data final. */
function upcomingOccurrences({ next_occurrence: next, frequency, due_day: dueDay, end_date: endDate }, count = 6) {
  const out = [];
  let current = next;
  while (current && out.length < count && (!endDate || current <= endDate)) {
    out.push(current);
    current = nextOccurrence(current, frequency, dueDay);
  }
  return out;
}

module.exports = { invoiceDates, invoicePeriodFor, installmentPeriods, firstOccurrence, nextOccurrence, upcomingOccurrences, clampDay };

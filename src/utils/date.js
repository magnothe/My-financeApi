/** Datas de negócio são DATEONLY (YYYY-MM-DD), sempre tratadas em UTC. */

const pad = (n) => String(n).padStart(2, '0');

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function lastDayOfMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Intervalo [início, fim] de um mês (month: 1-12). */
function monthRange(year, month) {
  return {
    start: `${year}-${pad(month)}-01`,
    end: `${year}-${pad(month)}-${pad(lastDayOfMonth(year, month))}`,
  };
}

/** Soma (ou subtrai) meses a partir de {year, month}. */
function addMonths({ year, month }, delta) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

/** Lista os últimos `count` meses terminando em {year, month} (inclusive), em ordem cronológica. */
function lastMonths({ year, month }, count) {
  return Array.from({ length: count }, (_, i) => addMonths({ year, month }, i - (count - 1)));
}

function currentPeriod() {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthKey({ year, month }) {
  return `${year}-${pad(month)}`;
}

module.exports = { today, monthRange, addMonths, lastMonths, currentPeriod, monthKey, lastDayOfMonth, pad };

function previousDay(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

module.exports.previousDay = previousDay;

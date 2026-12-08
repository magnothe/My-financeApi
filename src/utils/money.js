/**
 * Toda a aritmética monetária é feita em CENTAVOS (inteiros).
 * O banco guarda DECIMAL(14,2) e o Sequelize devolve strings ("123.45"),
 * que convertemos para centavos sem passar por ponto flutuante.
 */

function toCents(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Valor monetário inválido');
    return Math.round(value * 100);
  }
  const str = String(value).trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(str)) throw new TypeError(`Valor monetário inválido: ${value}`);
  const negative = str.startsWith('-');
  const [intPart, decPart = ''] = str.replace('-', '').split('.');
  const dec = (decPart + '000').slice(0, 3);
  let cents = Number(intPart) * 100 + Number(dec.slice(0, 2));
  if (Number(dec[2]) >= 5) cents += 1; // arredondamento half-up na 3ª casa
  return negative ? -cents : cents;
}

/** Centavos -> string decimal para gravar no banco ("1234.50"). */
function centsToDecimal(cents) {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const str = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return negative ? `-${str}` : str;
}

/** Centavos -> number para respostas JSON (apenas apresentação). */
function centsToNumber(cents) {
  return Number(centsToDecimal(cents));
}

/** Normaliza qualquer valor (string do banco, number) para number com 2 casas. */
function money(value) {
  return centsToNumber(toCents(value));
}

/**
 * Divide um total em N parcelas cuja soma é exatamente o total (RN054).
 * A diferença de arredondamento vai para a primeira parcela.
 */
function splitInstallments(totalCents, count) {
  if (!Number.isInteger(count) || count <= 0) throw new RangeError('Quantidade de parcelas inválida');
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}

function percent(partCents, totalCents) {
  if (!totalCents) return 0;
  return Math.round((partCents / totalCents) * 10000) / 100;
}

module.exports = { toCents, centsToDecimal, centsToNumber, money, splitInstallments, percent };

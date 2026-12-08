function escape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  // Evita CSV injection em planilhas (fórmulas iniciadas por = + - @)
  const safe = /^[=+\-@]/.test(str) && Number.isNaN(Number(str)) ? `'${str}` : str;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Gera CSV separado por ";" (padrão Excel pt-BR) com BOM UTF-8. */
function toCsv(columns, rows) {
  const header = columns.map((c) => escape(c.label)).join(';');
  const lines = rows.map((row) => columns.map((c) => escape(typeof c.value === 'function' ? c.value(row) : row[c.value])).join(';'));
  return '﻿' + [header, ...lines].join('\r\n');
}

module.exports = { toCsv };

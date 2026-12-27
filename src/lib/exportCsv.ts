// CSV para abrir direto no Excel / Google Planilhas em português:
// marca de codificação (acentos certos), separador ";" e vírgula decimal.

export type CsvColumn<R> = { label: string; value: (row: R) => unknown; decimals?: number }

const SEPARATOR = ';'
const FORMULA_START = /^[=+\-@\t\r]/ // o Excel executaria como fórmula

function cell(value: unknown, decimals?: number): string {
  if (value == null || value === '') return ''
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    const text = decimals == null ? String(value) : value.toFixed(decimals)
    return text.replace('.', ',')
  }
  let text = String(value)
  if (FORMULA_START.test(text)) text = `'${text}`
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv<R>(columns: CsvColumn<R>[], rows: R[]): string {
  const header = columns.map(c => cell(c.label))
  const body = rows.map(row => columns.map(c => cell(c.value(row), c.decimals)))
  return `﻿${[header, ...body].map(line => line.join(SEPARATOR)).join('\r\n')}\r\n`
}

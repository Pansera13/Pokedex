import test from 'node:test'
import assert from 'node:assert/strict'
import { toCsv } from '../src/lib/exportCsv.ts'

const columns = [
  { label: 'Carta', value: r => r.name },
  { label: 'Qtd', value: r => r.qty },
  { label: 'Valor (R$)', value: r => r.value, decimals: 2 },
]
const body = csv => csv.slice(1).split('\r\n')

test('começa com a marca de codificação e usa ; e quebra de linha do Windows', () => {
  const csv = toCsv(columns, [{ name: 'Pikachu', qty: 2, value: 12.5 }])
  assert.ok(csv.startsWith('﻿'))
  assert.equal(csv.slice(1), 'Carta;Qtd;Valor (R$)\r\nPikachu;2;12,50\r\n')
})

test('coluna de valor com duas casas e vírgula; vazio para valor ausente', () => {
  const rows = body(toCsv(columns, [{ name: 'Mew', qty: 1, value: null }, { name: 'Mewtwo', qty: 3, value: 1234.567 }, { name: 'Abra', qty: 1, value: 0 }]))
  assert.equal(rows[1], 'Mew;1;')
  assert.equal(rows[2], 'Mewtwo;3;1234,57')
  assert.equal(rows[3], 'Abra;1;0,00')
})

test('número sem casas definidas sai como está, com vírgula decimal', () => {
  const rows = body(toCsv([{ label: 'Nota', value: r => r.n }], [{ n: 9.5 }, { n: 10 }]))
  assert.deepEqual(rows.slice(1, 3), ['9,5', '10'])
})

test('coloca entre aspas texto com ; aspas ou quebra de linha', () => {
  const rows = body(toCsv(columns, [{ name: 'Nome; "apelido"\nlinha 2', qty: 1, value: 0 }]))
  assert.equal(rows.slice(1).join('\r\n'), '"Nome; ""apelido""\nlinha 2";1;0,00\r\n')
})

test('neutraliza texto que o Excel leria como fórmula', () => {
  const rows = body(toCsv([{ label: 'Obs', value: r => r.note }], [{ note: '=HYPERLINK("x")' }, { note: '+1' }, { note: '-2' }, { note: '@cmd' }]))
  assert.deepEqual(rows.slice(1, 5), [`"'=HYPERLINK(""x"")"`, "'+1", "'-2", "'@cmd"])
})

test('número negativo continua número (não é tratado como fórmula)', () => {
  const rows = body(toCsv([{ label: 'Diferença', value: r => r.d, decimals: 2 }], [{ d: -3.5 }]))
  assert.equal(rows[1], '-3,50')
})

test('valor que não é número finito sai vazio', () => {
  const rows = body(toCsv([{ label: 'Valor', value: r => r.v, decimals: 2 }], [{ v: NaN }, { v: Infinity }]))
  assert.deepEqual(rows.slice(1, 3), ['', ''])
})

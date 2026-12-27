import test from 'node:test'
import assert from 'node:assert/strict'
import { deckFormats } from '../src/lib/deckLegality.ts'

const card = (id, extra = {}) => ({ id, name: id, category: 'Trainer', energy_type: null, tcgdex_id: `x-${id}`, quantity: 1, ...extra })
const legal = (standard, expanded, reprint = {}) => ({ standard, expanded, reprint: { standard: null, expanded: null, ...reprint } })

test('deck todo legal nos dois formatos', () => {
  const cards = [card('a'), card('b')]
  const map = new Map([['x-a', legal(true, true)], ['x-b', legal(true, true)]])
  const f = deckFormats(cards, map)
  assert.deepEqual([f.standard.status, f.expanded.status], ['legal', 'legal'])
})

test('carta fora do Standard mas no Expanded: ilegal só no Standard, com a carta listada', () => {
  const f = deckFormats([card('a'), card('b')], new Map([['x-a', legal(false, true)], ['x-b', legal(true, true)]]))
  assert.equal(f.standard.status, 'illegal')
  assert.deepEqual(f.standard.illegal, ['a'])
  assert.equal(f.expanded.status, 'legal')
})

test('Energia básica é sempre legal, mesmo sem dado; Energia especial segue a TCGdex', () => {
  const basic = card('e', { category: 'Energy', energy_type: 'Normal', tcgdex_id: null })
  const special = card('s', { category: 'Energy', energy_type: 'Special' })
  const f = deckFormats([basic, special], new Map([['x-s', legal(false, false)]]))
  assert.deepEqual(f.standard.illegal, ['s'])
  assert.deepEqual(f.standard.unknown, [])
})

test('sem tcgdex_id ou sem resposta da TCGdex: não verificada (e não conta como ilegal)', () => {
  const f = deckFormats([card('a', { tcgdex_id: null }), card('b')], new Map([['x-b', null]]))
  assert.deepEqual([f.standard.status, f.standard.unknown, f.standard.illegal], ['unknown', ['a', 'b'], []])
})

test('ilegal pesa mais que não verificada no resultado do formato', () => {
  const f = deckFormats([card('a', { tcgdex_id: null }), card('b')], new Map([['x-b', legal(false, false)]]))
  assert.equal(f.standard.status, 'illegal')
})

test('impressão antiga com reimpressão legal conta como legal, guardando qual reimpressão', () => {
  const pokemon = card('p', { category: 'Pokemon' })
  const f = deckFormats([card('u'), pokemon], new Map([
    ['x-u', legal(false, true, { standard: 'sv01-196' })],
    ['x-p', legal(false, true, { standard: 'sv09-010' })],
  ]))
  assert.equal(f.standard.status, 'legal')
  assert.deepEqual(f.standard.viaReprint, [{ id: 'u', reprintId: 'sv01-196' }, { id: 'p', reprintId: 'sv09-010' }])
})

test('deck vazio: não verificado', () => {
  const f = deckFormats([], new Map())
  assert.equal(f.standard.status, 'unknown')
})

test('formato sem resposta (null) fica não verificado só nele; o outro formato segue normal', () => {
  const f = deckFormats([card('a')], new Map([['x-a', { standard: null, expanded: true, reprint: { standard: null, expanded: null } }]]))
  assert.deepEqual([f.standard.status, f.standard.unknown], ['unknown', ['a']])
  assert.equal(f.expanded.status, 'legal')
})

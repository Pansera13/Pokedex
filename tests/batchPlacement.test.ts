import test from 'node:test'
import assert from 'node:assert/strict'
import { planBinderPlacement, planPokedexInserts } from '../src/lib/batchPlacement.ts'

const NOW = '2026-12-19T12:00:00.000Z'
const empty = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })
const filled = (tcgdex_id, extra = {}) => ({ ...empty(), occupied: true, image_url: `https://assets.tcgdex.net/pt/sv/x/${tcgdex_id}/high.webp`, tcgdex_id, language: 'PT_BR', ...extra })
const card = (tcgdexId, extra = {}) => ({
  tcgdexId, name: 'Pikachu', localId: '025', total: 165, pokemonId: 25, collection: '151', language: 'PT_BR', rarity: 'COMMON',
  image_url: `https://assets.tcgdex.net/pt/sv/x/${tcgdexId}/high.webp`, ...extra,
})
const item = (key, c, quantity = 1) => ({ key, card: c, quantity })

test('fichário: ocupa os primeiros espaços vazios, na ordem das folhas, pulando os mesclados', () => {
  const pages = [
    { id: 'p2', position: 1, slots: [empty(), empty()] },
    { id: 'p1', position: 0, slots: [filled('a'), null, empty()] }, // null = espaço coberto por mescla
  ]
  const { changedPages, newPages, placements } = planBinderPlacement({ pages, items: [item('i1', card('sv1-1')), item('i2', card('sv1-2'))], cols: 3, rows: 1, isExcess: false, now: NOW })
  assert.deepEqual(placements.map(p => [p.key, p.pageId, p.slot]), [['i1', 'p1', 2], ['i2', 'p2', 0]])
  assert.equal(newPages.length, 0)
  const p1 = changedPages.find(p => p.id === 'p1').slots[2]
  assert.deepEqual(
    { occupied: p1.occupied, tcgdex_id: p1.tcgdex_id, pokemon_id: p1.pokemon_id, collection: p1.collection, language: p1.language, rarity: p1.rarity, notes: p1.notes, added_at: p1.added_at, quantity: p1.quantity },
    { occupied: true, tcgdex_id: 'sv1-1', pokemon_id: 25, collection: '151', language: 'PT_BR', rarity: 'COMMON', notes: 'Pikachu · 025/165', added_at: NOW, quantity: undefined },
  )
})

test('fichário: cada cópia ocupa um espaço; sem espaço, cria folhas novas no formato do fichário', () => {
  const pages = [{ id: 'p1', position: 4, slots: [filled('a'), empty()] }]
  const { changedPages, newPages, placements } = planBinderPlacement({ pages, items: [item('i1', card('sv1-1'), 4)], cols: 2, rows: 1, isExcess: false, now: NOW })
  assert.equal(placements.length, 4)
  assert.equal(changedPages[0].slots[1].tcgdex_id, 'sv1-1')
  assert.equal(newPages.length, 2)
  assert.deepEqual(newPages.map(p => p.position), [5, 6])
  assert.deepEqual(newPages.map(p => p.slots.length), [2, 2])
  assert.deepEqual(newPages.map(p => p.slots.filter(s => s.occupied).length), [2, 1])
})

test('fichário vazio (sem folhas): começa pela posição 0', () => {
  const { newPages } = planBinderPlacement({ pages: [], items: [item('i1', card('sv1-1'))], cols: 3, rows: 3, isExcess: false, now: NOW })
  assert.deepEqual([newPages.length, newPages[0].position, newPages[0].slots.length], [1, 0, 9])
})

test('Excesso: carta que já existe (mesmo id e idioma) soma no espaço existente, até 99', () => {
  const pages = [{ id: 'p1', position: 0, slots: [filled('sv1-1', { quantity: 97 }), empty()] }]
  const { changedPages, placements, newPages } = planBinderPlacement({ pages, items: [item('i1', card('sv1-1'), 5)], cols: 2, rows: 1, isExcess: true, now: NOW })
  assert.equal(changedPages[0].slots[0].quantity, 99)
  assert.equal(changedPages[0].slots[1].occupied, false)
  assert.deepEqual([placements[0].merged, placements[0].capped], [true, true])
  assert.equal(newPages.length, 0)
})

test('Excesso: mesma carta em outro idioma ocupa espaço novo; carta nova entra com a quantidade', () => {
  const pages = [{ id: 'p1', position: 0, slots: [filled('sv1-1'), empty(), empty()] }]
  const { changedPages } = planBinderPlacement({ pages, items: [item('i1', card('sv1-1', { language: 'EN' }), 2)], cols: 3, rows: 1, isExcess: true, now: NOW })
  const slot = changedPages[0].slots[1]
  assert.deepEqual([slot.tcgdex_id, slot.language, slot.quantity], ['sv1-1', 'EN', 2])
})

test('Excesso: a mesma carta duas vezes no lote vira um espaço só', () => {
  const pages = [{ id: 'p1', position: 0, slots: [empty(), empty()] }]
  const { changedPages, placements } = planBinderPlacement({ pages, items: [item('i1', card('sv1-1')), item('i2', card('sv1-1'), 2)], cols: 2, rows: 1, isExcess: true, now: NOW })
  assert.equal(changedPages[0].slots[0].quantity, 3)
  assert.equal(changedPages[0].slots[1].occupied, false)
  assert.deepEqual(placements.map(p => [p.key, p.slot, p.merged]), [['i1', 0, false], ['i2', 0, true]])
})

test('não altera as folhas recebidas', () => {
  const pages = [{ id: 'p1', position: 0, slots: [empty()] }]
  const before = JSON.stringify(pages)
  planBinderPlacement({ pages, items: [item('i1', card('sv1-1'))], cols: 1, rows: 1, isExcess: false, now: NOW })
  assert.equal(JSON.stringify(pages), before)
})

test('Pokédex: um registro por cópia; destaque só se ainda não houver, inclusive dentro do lote', () => {
  const { rows, toExcess } = planPokedexInserts([
    item('i1', card('sv1-1'), 2), // Pikachu: sem destaque ainda → a 1ª cópia vira destaque
    item('i2', card('sv1-4', { pokemonId: 6, name: 'Charizard' })), // Charizard já tem destaque
  ], new Set([6]))
  assert.equal(toExcess.length, 0)
  assert.deepEqual(rows.map(r => [r.pokemon_id, r.is_featured, r.tcgdex_id]), [[25, true, 'sv1-1'], [25, false, 'sv1-1'], [6, false, 'sv1-4']])
  assert.deepEqual(
    { image_url: rows[0].image_url, collection: rows[0].collection, language: rows[0].language, rarity: rows[0].rarity, notes: rows[0].notes },
    { image_url: 'https://assets.tcgdex.net/pt/sv/x/sv1-1/high.webp', collection: '151', language: 'PT_BR', rarity: 'COMMON', notes: 'Pikachu · 025/165' },
  )
})

test('Pokédex: Treinador e Energia (sem Pokémon) vão para o Excesso', () => {
  const trainer = item('t1', card('sv1-181', { pokemonId: null, name: 'Nest Ball' }), 3)
  const { rows, toExcess } = planPokedexInserts([trainer, item('i1', card('sv1-1'))], new Set())
  assert.equal(rows.length, 1)
  assert.deepEqual(toExcess.map(i => [i.key, i.quantity]), [['t1', 3]])
})

test('Excesso: cartas sem id nem imagem não se somam entre si', () => {
  const pages = [{ id: 'p1', position: 0, slots: [empty(), empty()] }]
  const semRef = name => card(null, { name, image_url: null })
  const { changedPages, placements } = planBinderPlacement({ pages, items: [item('a', semRef('Caseira A')), item('b', semRef('Caseira B'))], cols: 2, rows: 1, isExcess: true, now: NOW })
  assert.deepEqual(placements.map(p => [p.key, p.slot, p.merged]), [['a', 0, false], ['b', 1, false]])
  assert.deepEqual(changedPages[0].slots.map(s => s.notes), ['Caseira A · 025/165', 'Caseira B · 025/165'])
})

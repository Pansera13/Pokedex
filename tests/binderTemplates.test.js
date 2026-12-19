import test from 'node:test'
import assert from 'node:assert/strict'
import { regionReservations, setReservations, templatePages, REGION_ALL } from '../src/lib/binderTemplates.js'
import { planBinderPlacement } from '../src/lib/batchPlacement.js'
import { reformatPages } from '../src/lib/binderReformat.js'

test('Pokédex por região: um espaço por Pokémon da região, na ordem da Pokédex', () => {
  const kanto = regionReservations('Kanto')
  assert.equal(kanto.length, 151)
  assert.deepEqual(kanto[0], { pokemon_id: 1, name: 'Bulbasaur', number: '001' })
  assert.deepEqual(kanto.at(-1), { pokemon_id: 151, name: 'Mew', number: '151' })
  assert.equal(regionReservations('Johto')[0].pokemon_id, 152)
  assert.equal(regionReservations(REGION_ALL).length, 1025)
  assert.deepEqual(regionReservations('Atlântida'), [])
})

test('Set inteiro: cartas ordenadas pelo número (números antes de TG/SV), com imagem oficial', () => {
  const set = {
    id: 'sv03.5', total: 207,
    cards: [
      { id: 'sv03.5-10', localId: '10', name: 'Weedle', image_url: 'https://assets.tcgdex.net/en/sv/sv03.5/10/high.webp' },
      { id: 'sv03.5-2', localId: '2', name: 'Ivysaur', image_url: null },
      { id: 'sv03.5-TG1', localId: 'TG1', name: 'Extra', image_url: null },
      { id: 'sv03.5-1', localId: '1', name: 'Bulbasaur', image_url: null },
    ],
  }
  const list = setReservations(set)
  assert.deepEqual(list.map(r => r.number), ['1', '2', '10', 'TG1'])
  assert.deepEqual(list[2], { tcgdex_id: 'sv03.5-10', name: 'Weedle', number: '10', total: 207, image_url: 'https://assets.tcgdex.net/en/sv/sv03.5/10/high.webp' })
})

test('folhas no formato escolhido, cada espaço reservado e vazio; sobra da última folha fica livre', () => {
  const pages = templatePages(regionReservations('Kanto'), 3, 3)
  assert.equal(pages.length, 17) // 151 / 9 → 17 folhas
  const first = pages[0][0]
  assert.deepEqual([first.occupied, first.image_url, first.reserved.pokemon_id], [false, null, 1])
  assert.equal(pages[16].filter(s => s.reserved).length, 151 - 16 * 9)
  assert.equal(pages[16].at(-1).reserved, undefined)
  assert.deepEqual(templatePages([], 3, 3), [])
})

test('modo lote não ocupa espaço reservado', () => {
  const pages = [{ id: 'p1', position: 0, slots: templatePages([{ pokemon_id: 1, name: 'Bulbasaur', number: '001' }], 2, 1)[0] }]
  const card = { tcgdexId: 'x-1', name: 'Pikachu', pokemonId: 25, image_url: 'https://x/p.png' }
  const { placements } = planBinderPlacement({ pages, items: [{ key: 'i', card, quantity: 1 }], cols: 2, rows: 1, isExcess: false, now: 'n' })
  assert.deepEqual(placements.map(p => p.slot), [1])
})

test('duplicar com outro formato mantém a reserva na mesma posição (e move se a posição sumir)', () => {
  const slots = templatePages(regionReservations('Kanto').slice(0, 3), 3, 1)[0] // Bulbasaur Ivysaur Venusaur
  const { pages } = reformatPages({ pages: [{ id: 'p', position: 0, slots }], oldCols: 3, cols: 2, rows: 2 })
  assert.deepEqual(pages[0].map(s => s.reserved?.pokemon_id ?? null), [1, 2, 3, null])
})

test('modo lote coloca a carta na reserva dela (mesmo id do set ou mesmo Pokémon) antes do 1º espaço livre', () => {
  const setSlots = templatePages([
    { tcgdex_id: 'sv1-1', name: 'A', number: '1', total: 3, image_url: null },
    { tcgdex_id: 'sv1-2', name: 'B', number: '2', total: 3, image_url: null },
  ], 3, 1)[0]
  const dexSlots = templatePages(regionReservations('Kanto').slice(0, 2), 2, 1)[0] // Bulbasaur, Ivysaur
  const pages = [{ id: 's', position: 0, slots: setSlots }, { id: 'd', position: 1, slots: dexSlots }]
  const items = [
    { key: 'b', card: { tcgdexId: 'sv1-2', name: 'B', pokemonId: 5, image_url: 'https://x/b.png' }, quantity: 2 },
    { key: 'ivy', card: { tcgdexId: 'outro-9', name: 'Ivysaur', pokemonId: 2, image_url: 'https://x/i.png' }, quantity: 1 },
  ]
  const { placements, changedPages } = planBinderPlacement({ pages, items, cols: 3, rows: 1, isExcess: false, now: 'n' })
  // 1ª cópia de B vai na reserva; a 2ª não tem reserva livre e vai no espaço livre; Ivysaur na reserva dele
  assert.deepEqual(placements.map(p => [p.key, p.pageId, p.slot]), [['b', 's', 1], ['b', 's', 2], ['ivy', 'd', 1]])
  const reservedB = changedPages.find(p => p.id === 's').slots[1]
  assert.deepEqual([reservedB.occupied, reservedB.reserved.tcgdex_id], [true, 'sv1-2'])
})

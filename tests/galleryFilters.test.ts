import test from 'node:test'
import assert from 'node:assert/strict'
import pokemon from '../src/data/pokemon.json' with { type: 'json' }
import { filterGallery, TYPE_LABELS } from '../src/lib/galleryFilters.ts'

const cards = [
  { pokemon_id: 6, is_featured: true, collection: 'A', language: 'JA', rarity: 'RARE', image_url: 'featured' },
  { pokemon_id: 6, is_featured: false, collection: 'B', language: 'EN', rarity: 'COMMON', image_url: 'second' },
]
const gallery = query => filterGallery(pokemon, cards, new URLSearchParams(query))
const ids = query => gallery(query).filtered.map(p => p.id)

test('catálogo completo com tipos válidos e gerações de estreia', () => {
  assert.equal(pokemon.length, 1025)
  const limits = [151, 251, 386, 493, 649, 721, 809, 905, 1025]
  pokemon.forEach((p, i) => {
    assert.equal(p.id, i + 1)
    assert.equal(p.generation, 1 + limits.findIndex(n => p.id <= n))
    assert.ok([1, 2].includes(p.types.length) && p.types.every(t => TYPE_LABELS[t]))
  })
})

test('combina nome parcial, tipo secundário, geração, região e número', () => {
  assert.deepEqual(ids('name=CHÁR&type=flying&generation=1&region=Kanto&min=4&max=6'), [6])
  assert.deepEqual(ids('name=charizard&type=fire&generation=2'), [])
  assert.deepEqual(ids('name=Nidoran♀'), [29])
  assert.deepEqual(ids('name=Mr.%20Mime'), [122])
})

test('filtra a mesma carta, inclusive fora do destaque, sem duplicar Pokémon', () => {
  assert.deepEqual(ids('collection=A&language=EN'), [])
  assert.deepEqual(ids('language=JA&rarity=COMMON'), [])
  const result = gallery('collection=B&language=EN&rarity=COMMON')
  assert.equal(result.filtered.length, 1)
  assert.equal(result.cardMap[6].imageUrl, 'second')
  assert.equal(result.hasActiveFilters, true)
  assert.equal(gallery('').cardMap[6].imageUrl, 'featured')
})

test('mantém status, inclusive em combinações sem resultado', () => {
  assert.deepEqual(ids('status=unregistered&rarity=RARE'), [])
  assert.deepEqual(ids('status=registered&type=fire'), [6])
  assert.deepEqual(ids('status=unregistered&name=char&region=Kanto'), [4, 5])
  assert.equal(gallery('rows=3&cols=4&page=2').hasActiveFilters, false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDeck } from '../src/lib/deckCollection.ts'

// ids de deck_cards são texto (uuid) no banco
const card = (id: number, tcgdex_ref: string | null, quantity: number) => ({ id: String(id), tcgdex_ref, quantity, name: 'Pikachu', set_name: '151' })

const slot = (key, quantity, isExcess = true) => ({ key, source: 'slot', tcgdex_ref: 'a', quantity, isExcess })

test('soma fichário escolhido e Excesso sem compensar outra edição de mesmo nome', () => {
  const items = [slot('pasta', 1, false), slot('extra', 3)]
  const result = compareDeck([card(4, 'a', 4), card(5, 'b', 2)], items, [{ card_ref: 'a', overrides: { pasta: true } }])
  assert.equal(result.byCard.get('4'), 0)
  assert.equal(result.byCard.get('5'), 2)
  assert.equal(result.missing, 2)
  assert.deepEqual(result.wishes.map(w => w.tcgdexId), ['b'])
  assert.equal(result.wishes[0].collection, '151')
})

test('distribui cópias entre linhas da mesma edição e envia um desejo', () => {
  const result = compareDeck([card(1, 'a', 3), card(2, 'a', 2)], [slot('extra', 2)])
  assert.deepEqual([...result.byCard.values()], [1, 2])
  assert.equal(result.missing, 3)
  assert.equal(result.wishes.length, 1)
})

test('não inventa correspondências ou desejos sem identificação', () => {
  const result = compareDeck([card(1, null, 2), card(3, 'id inválido', 1)], [{ ...slot('sem-id', 1), tcgdex_ref: null }])
  assert.equal(result.unknown, 3)
  assert.equal(result.missing, 0)
  assert.deepEqual(result.wishes, [])
})

test('prioriza somente o Excesso, exibe a pasta e ignora a Pokédex', () => {
  const items = [slot('pasta', 1, false), slot('extra', 2), { ...slot('dex', 5), source: 'pokedex' }]
  const result = compareDeck([card(1, 'a', 3)], items)
  assert.equal(result.missing, 1)
  assert.deepEqual(result.sources.get('1').items.map(i => i.key), ['extra', 'pasta'])
})

test('desmarcar Excesso e informar soltas recalcula faltas sem mudar o deck ou a coleção', () => {
  const cards = [card(1, 'a', 4)]
  const items = [slot('reservado', 5), slot('livre', 1)]
  const prefs = [{ card_ref: 'a', loose_quantity: 2, overrides: { reservado: false } }]
  assert.equal(compareDeck(cards, items, prefs).missing, 1)
  assert.equal(compareDeck(cards, items).missing, 0)
  assert.equal(cards[0].quantity, 4)
  assert.equal(items[0].quantity, 5)
})

test('cópias soltas independem dos fichários e não duplicam entre idiomas', () => {
  const cards = [card(1, 'a', 2), card(2, 'a', 1)]
  const result = compareDeck(cards, [], [{ card_ref: 'a', loose_quantity: 2 }])
  assert.equal(result.missing, 1)
  assert.equal(result.wishes.length, 1)
  assert.deepEqual(compareDeck(cards, [], [{ card_ref: 'a', loose_quantity: 4 }]).wishes, [])
})

test('permite confirmar cópias sem identificação manualmente', () => {
  const result = compareDeck([card(1, null, 2)], [], [{ card_ref: 'local:1', loose_quantity: 2 }])
  assert.equal(result.unknown, 0)
  assert.equal(result.byCard.get('1'), 0)
})

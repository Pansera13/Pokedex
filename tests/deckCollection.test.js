import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDeck } from '../src/lib/deckCollection.js'

const card = (id, tcgdex_ref, quantity) => ({ id, tcgdex_ref, quantity, name: 'Pikachu', set_name: '151' })

test('soma fichário e Excesso sem compensar outra edição de mesmo nome', () => {
  const items = [card(2, 'a', 1), card(3, 'a', 3)]
  const result = compareDeck([card(4, 'a', 4), card(5, 'b', 2)], items)
  assert.equal(result.byCard.get(4), 0)
  assert.equal(result.byCard.get(5), 2)
  assert.equal(result.missing, 2)
  assert.deepEqual(result.wishes.map(w => w.tcgdexId), ['b'])
  assert.equal(result.wishes[0].collection, '151')
})

test('distribui cópias entre linhas da mesma edição e envia um desejo', () => {
  const result = compareDeck([card(1, 'a', 3), card(2, 'a', 2)], [card(3, 'a', 2)])
  assert.deepEqual([...result.byCard.values()], [1, 2])
  assert.equal(result.missing, 3)
  assert.equal(result.wishes.length, 1)
})

test('não inventa correspondências ou desejos sem identificação', () => {
  const result = compareDeck([card(1, null, 2), card(3, 'id inválido', 1)], [card(2, null, 1)])
  assert.equal(result.unknown, 3)
  assert.equal(result.missing, 0)
  assert.deepEqual(result.wishes, [])
})

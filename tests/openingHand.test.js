import test from 'node:test'
import assert from 'node:assert/strict'
import { chanceOfBasic, drawOpeningHand, HAND_SIZE } from '../src/lib/openingHand.js'

const card = (id, quantity, basic) => ({ id, quantity, basic })

test('chance de ter ao menos 1 Básico na mão de 7 (conta exata)', () => {
  assert.equal(chanceOfBasic(60, 0), 0)
  assert.equal(chanceOfBasic(60, 60), 1)
  assert.ok(Math.abs(chanceOfBasic(60, 10) - 0.74137) < 1e-4)
  assert.ok(Math.abs(chanceOfBasic(60, 12) - 0.80935) < 1e-4)
  assert.equal(chanceOfBasic(5, 1), null) // menos cartas que a mão
})

test('mão tem 7 cartas e respeita as quantidades do deck', () => {
  const cards = [card('a', 4, true), card('b', 3, false), card('c', 53, false)]
  for (let n = 0; n < 50; n++) {
    const { hand } = drawOpeningHand(cards, Math.random)
    assert.equal(hand.length, HAND_SIZE)
    const count = id => hand.filter(c => c.id === id).length
    assert.ok(count('a') <= 4 && count('b') <= 3)
    assert.ok(hand.some(c => c.basic)) // com mulligan, toda mão final tem Básico
  }
})

test('mulligan conta as mãos trocadas', () => {
  // Fisher-Yates: com 0,999999 a ordem fica igual (Básico em 8º, fora da mão); com 0 o Básico vem para a mão
  const cards = [card('x', 7, false), card('basic', 1, true)]
  let call = 0
  const rng = () => (call++ < 7 ? 0.999999 : 0)
  const { hand, mulligans } = drawOpeningHand(cards, rng)
  assert.equal(mulligans, 1)
  assert.ok(hand.some(c => c.basic))
})

test('deck sem nenhum Básico conhecido: uma mão só, sem repetir para sempre', () => {
  const { hand, mulligans, noBasics } = drawOpeningHand([card('x', 60, false)], Math.random)
  assert.deepEqual([hand.length, mulligans, noBasics], [7, 0, true])
})

test('deck com menos de 7 cartas: não compra', () => {
  assert.equal(drawOpeningHand([card('a', 3, true)], Math.random), null)
})

test('se chegar ao limite de mulligans (rng sempre ruim), avisa em vez de fingir que veio Básico', () => {
  const cards = [card('x', 7, false), card('basic', 1, true)]
  const result = drawOpeningHand(cards, () => 0.999999) // ordem nunca muda: Básico sempre em 8º
  assert.equal(result.capped, true)
  assert.equal(result.hand.some(c => c.basic), false)
})

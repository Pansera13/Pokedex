import test from 'node:test'
import assert from 'node:assert/strict'
import { ownerPage, pageUpdate, priceDifference } from '../src/lib/physicalCard.js'

test('resultado por unidade usa centavos, inclusive custo zero e empate', () => {
  assert.equal(priceDifference(20.12, '19.99'), 0.13)
  assert.equal(priceDifference(0, 1.50), -1.5)
  assert.equal(priceDifference(12.343, 12.34), 0)
  assert.equal(priceDifference(1, 0), 1)
  assert.equal(priceDifference(null, 0), null)
  assert.equal(priceDifference(15, ''), null)
  assert.equal(priceDifference(15, null), null)
})

test('compra privada mantém índice e gradeação pública sem vazar custo nem data', () => {
  const slot = { occupied: true, grade: 9.5, grading_company: 'CGC', quantity: 4 }
  const purchase = { purchase_price_brl: 0, purchase_date: '2026-12-15' }
  const slots = [null, { ...slot, ...purchase }]
  const update = pageUpdate(slots, { slots: [] })
  assert.deepEqual(update.slots, [null, slot])
  assert.deepEqual(update.slot_purchases, { 1: purchase })
  assert.deepEqual(ownerPage(update).slots, slots)
  assert.deepEqual(pageUpdate([null, slot], { slots }).slot_purchases, {})
})

test('espaços esvaziados por troca não herdam compras antigas', () => {
  const empty = { occupied: false }
  const result = ownerPage({ slots: [empty], slot_purchases: { 0: { purchase_price_brl: 15 } } })
  assert.deepEqual(result.slots, [empty])
  assert.deepEqual(pageUpdate([{ occupied: true }], result).slot_purchases, {})
})

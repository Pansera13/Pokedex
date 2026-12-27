import test from 'node:test'
import assert from 'node:assert/strict'
import { planMove } from '../src/lib/cardMove.ts'

const empty = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })
const card = (id, extra = {}) => ({
  ...empty(), occupied: true, image_url: `https://assets.tcgdex.net/pt/sv/sv1/${id}/high.webp`, tcgdex_id: `sv1-${id}`,
  language: 'PT_BR', notes: `Carta ${id}`, condition: 'NM', purchase_price_brl: 12, added_at: 'ontem', ...extra,
})
const page = (id, position, slots) => ({ id, position, slots })
const base = { targetCols: 2, targetRows: 1 }

test('fichário → fichário: vai para o espaço escolhido com todos os dados; a origem fica vazia', () => {
  const source = page('s', 0, [card('1'), empty()])
  const target = [page('t1', 0, [card('9'), empty()])]
  const plan = planMove({ ...base, source, sourceIdx: 0, targetPages: target, targetIsExcess: false, choice: { pageId: 't1', slot: 1 } })
  assert.equal(plan.error, undefined)
  assert.deepEqual(plan.source.slots[0], empty())
  const moved = plan.target.slots[1]
  assert.deepEqual([moved.tcgdex_id, moved.condition, moved.purchase_price_brl, moved.added_at, moved.occupied], ['sv1-1', 'NM', 12, 'ontem', true])
  assert.deepEqual([plan.target.pageId, plan.target.slot, plan.target.newPage], ['t1', 1, false])
})

test('sem escolha: reserva da própria carta primeiro, depois o primeiro espaço livre; sem espaço, folha nova', () => {
  const source = page('s', 0, [card('2')])
  const reservedOther = { ...empty(), reserved: { tcgdex_id: 'sv1-7', name: 'X', number: '7' } }
  const reservedMine = { ...empty(), reserved: { tcgdex_id: 'sv1-2', name: 'Y', number: '2' } }
  const auto = planMove({ ...base, source, sourceIdx: 0, targetPages: [page('t', 0, [reservedOther, empty()]), page('u', 1, [reservedMine, empty()])], targetIsExcess: false })
  assert.deepEqual([auto.target.pageId, auto.target.slot], ['u', 0])
  assert.equal(auto.target.slots[0].reserved.tcgdex_id, 'sv1-2') // a reserva continua no espaço
  const firstFree = planMove({ ...base, source, sourceIdx: 0, targetPages: [page('t', 0, [reservedOther, empty()])], targetIsExcess: false })
  assert.deepEqual([firstFree.target.pageId, firstFree.target.slot], ['t', 1])
  const full = planMove({ ...base, source, sourceIdx: 0, targetPages: [page('t', 3, [card('8'), card('9')])], targetIsExcess: false })
  assert.deepEqual([full.target.newPage, full.target.position, full.target.slot, full.target.slots.length], [true, 4, 0, 2])
})

test('espaço escolhido ocupado é recusado', () => {
  const plan = planMove({ ...base, source: page('s', 0, [card('1')]), sourceIdx: 0, targetPages: [page('t', 0, [card('9'), empty()])], targetIsExcess: false, choice: { pageId: 't', slot: 0 } })
  assert.match(plan.error, /ocupado/)
})

test('origem reservada por modelo: a reserva volta; a reserva da origem não vai junto', () => {
  const reserved = { tcgdex_id: 'sv1-1', name: 'A', number: '1' }
  const source = page('s', 0, [{ ...card('1'), reserved }])
  const plan = planMove({ ...base, source, sourceIdx: 0, targetPages: [page('t', 0, [empty(), empty()])], targetIsExcess: false })
  assert.deepEqual(plan.source.slots[0], { ...empty(), reserved })
  assert.equal(plan.target.slots[0].reserved, undefined)
})

test('origem mesclada: o espaço continua mesclado e vazio; no destino a carta ocupa 1 espaço', () => {
  const source = page('s', 0, [card('1', { colspan: 2 }), null])
  const plan = planMove({ ...base, source, sourceIdx: 0, targetPages: [page('t', 0, [empty(), empty()])], targetIsExcess: false })
  assert.deepEqual([plan.source.slots[0].colspan, plan.source.slots[0].occupied, plan.source.slots[1]], [2, false, null])
  assert.deepEqual([plan.target.slots[0].colspan, plan.target.slots[0].rowspan], [1, 1])
})

test('→ Excesso: soma na mesma carta e idioma; senão ocupa espaço novo com quantidade 1', () => {
  const source = page('s', 0, [card('1')])
  const merged = planMove({ ...base, source, sourceIdx: 0, targetIsExcess: true, targetPages: [page('x', 0, [card('1', { quantity: 3 }), empty()])] })
  assert.deepEqual([merged.target.slot, merged.target.slots[0].quantity, merged.merged], [0, 4, true])
  const otherLang = planMove({ ...base, source, sourceIdx: 0, targetIsExcess: true, targetPages: [page('x', 0, [card('1', { language: 'EN' }), empty()])] })
  assert.deepEqual([otherLang.target.slot, otherLang.target.slots[1].quantity, otherLang.merged], [1, 1, false])
})

test('→ Excesso já com 99 dessa carta: recusa (não perde a carta)', () => {
  const plan = planMove({ ...base, source: page('s', 0, [card('1')]), sourceIdx: 0, targetIsExcess: true, targetPages: [page('x', 0, [card('1', { quantity: 99 })])] })
  assert.match(plan.error, /99/)
})

test('Excesso ×4 → fichário: vai 1 cópia (sem quantidade); o Excesso fica com ×3', () => {
  const source = page('s', 0, [card('1', { quantity: 4 })])
  const plan = planMove({ ...base, source, sourceIdx: 0, sourceIsExcess: true, targetIsExcess: false, targetPages: [page('t', 0, [empty(), empty()])] })
  assert.equal(plan.source.slots[0].quantity, 3)
  assert.equal(plan.source.slots[0].occupied, true)
  assert.equal(plan.target.slots[0].quantity, undefined)
  assert.equal(plan.sourceKeepsCard, true)
})

test('não altera as folhas recebidas; espaço de origem vazio é recusado', () => {
  const source = page('s', 0, [card('1'), empty()])
  const target = [page('t', 0, [empty(), empty()])]
  const before = JSON.stringify([source, target])
  planMove({ ...base, source, sourceIdx: 0, targetPages: target, targetIsExcess: false })
  assert.equal(JSON.stringify([source, target]), before)
  assert.match(planMove({ ...base, source, sourceIdx: 1, targetPages: target, targetIsExcess: false }).error, /vazio/)
})

test('preço pago não duplica: tirando 1 cópia do Excesso ×N, o preço fica com a pilha da origem', () => {
  const source = page('s', 0, [card('1', { quantity: 3, purchase_price_brl: 30, purchase_date: '2026-01-01' })])
  const plan = planMove({ ...base, source, sourceIdx: 0, sourceIsExcess: true, targetIsExcess: false, targetPages: [page('t', 0, [empty(), empty()])] })
  assert.deepEqual([plan.source.slots[0].purchase_price_brl, plan.source.slots[0].purchase_date], [30, '2026-01-01'])
  assert.deepEqual([plan.target.slots[0].purchase_price_brl, plan.target.slots[0].purchase_date], [undefined, undefined])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { reformatPages } from '../src/lib/binderReformat.js'

const empty = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })
const card = (notes, extra = {}) => ({ ...empty(), occupied: true, image_url: `https://x/${notes}.png`, notes, ...extra })
const page = (position, slots) => ({ id: `p${position}`, position, slots })
const notesOf = slots => slots.map(s => (s === null ? 'X' : s.notes ?? '.'))

test('mesma posição (linha e coluna) e vazios continuam vazios', () => {
  // 3×2 → 4×3: A . B / . C .
  const src = [page(0, [card('A'), empty(), card('B'), empty(), card('C'), empty()])]
  const { pages, removed, moved } = reformatPages({ pages: src, oldCols: 3, cols: 4, rows: 3 })
  assert.equal(pages.length, 1)
  assert.deepEqual(notesOf(pages[0]), ['A', '.', 'B', '.', '.', 'C', '.', '.', '.', '.', '.', '.'])
  assert.deepEqual([removed.length, moved], [0, 0])
})

test('posição que não existe mais vai para o próximo espaço livre, na mesma folha ou nas seguintes', () => {
  // 3×2 → 2×2. Folha 1: A B C / D . F  → C e F (coluna 3) não existem
  const src = [
    page(0, [card('A'), card('B'), card('C'), card('D'), empty(), card('F')]),
    page(1, [card('G'), empty(), empty(), empty(), empty(), empty()]),
  ]
  const { pages, moved } = reformatPages({ pages: src, oldCols: 3, cols: 2, rows: 2 })
  // C procura a partir da linha seguinte → (1,1); F procura a partir da linha 3, que não existe → folha 2
  assert.deepEqual(notesOf(pages[0]), ['A', 'B', 'D', 'C'])
  assert.deepEqual(notesOf(pages[1]), ['G', 'F', '.', '.'])
  assert.equal(moved, 2)
})

test('linha que não existe mais segue para a folha seguinte; sem espaço, cria folha nova', () => {
  // 1×3 → 1×1: A / B / C
  const src = [page(0, [card('A'), card('B'), card('C')])]
  const { pages } = reformatPages({ pages: src, oldCols: 1, cols: 1, rows: 1 })
  assert.deepEqual(pages.map(notesOf), [['A'], ['B'], ['C']])
})

test('quem foi movido não toma a posição de uma carta que já estava lá', () => {
  // 2×1 → 1×1, duas folhas: [A B] [C .]  → B não fica em cima de C
  const src = [page(0, [card('A'), card('B')]), page(1, [card('C'), empty()])]
  const { pages } = reformatPages({ pages: src, oldCols: 2, cols: 1, rows: 1 })
  assert.deepEqual(pages.map(notesOf), [['A'], ['C'], ['B']])
})

test('mescla que cabe é mantida no mesmo lugar', () => {
  // 3×2 com 2×2 em (0,0): M M B / M M C  → 2×3
  const src = [page(0, [card('M', { colspan: 2, rowspan: 2 }), null, card('B'), null, null, card('C')])]
  const { pages, removed } = reformatPages({ pages: src, oldCols: 3, cols: 2, rows: 3 })
  assert.deepEqual(notesOf(pages[0]), ['M', 'X', 'X', 'X', 'B', 'C'])
  assert.deepEqual([pages[0][0].colspan, pages[0][0].rowspan], [2, 2])
  assert.equal(removed.length, 0)
})

test('mescla que não cabe é desfeita e a carta dela não vai para a cópia (avisada)', () => {
  // 3×1: A M M → 2×1 não comporta M
  const src = [page(0, [card('A'), card('M', { colspan: 2 }), null])]
  const { pages, removed } = reformatPages({ pages: src, oldCols: 3, cols: 2, rows: 1 })
  assert.deepEqual(notesOf(pages[0]), ['A', '.'])
  assert.deepEqual(removed, [{ page: 1, row: 1, col: 2, name: 'M' }])
})

test('mescla vazia que não cabe só some, sem aviso', () => {
  const src = [page(0, [{ ...empty(), colspan: 2 }, null])]
  const { pages, removed } = reformatPages({ pages: src, oldCols: 2, cols: 1, rows: 1 })
  assert.deepEqual(notesOf(pages[0]), ['.'])
  assert.equal(removed.length, 0)
})

test('copia todos os dados da carta e não altera as folhas recebidas', () => {
  const src = [page(0, [card('A', { quantity: 3, condition: 'NM', purchase_price_brl: 10, added_at: 'x' })])]
  const before = JSON.stringify(src)
  const { pages } = reformatPages({ pages: src, oldCols: 1, cols: 2, rows: 2 })
  const a = pages[0][0]
  assert.deepEqual([a.quantity, a.condition, a.purchase_price_brl, a.added_at], [3, 'NM', 10, 'x'])
  assert.equal(JSON.stringify(src), before)
})

test('folhas fora de ordem são lidas pela posição; fichário sem folhas gera uma folha vazia', () => {
  const { pages } = reformatPages({ pages: [page(1, [card('B')]), page(0, [card('A')])], oldCols: 1, cols: 1, rows: 1 })
  assert.deepEqual(pages.map(notesOf), [['A'], ['B']])
  const vazio = reformatPages({ pages: [], oldCols: 3, cols: 2, rows: 2 })
  assert.deepEqual(vazio.pages.map(notesOf), [['.', '.', '.', '.']])
})

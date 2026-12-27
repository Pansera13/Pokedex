import test from 'node:test'
import assert from 'node:assert/strict'
import { filterSlots } from '../src/lib/slotFilters.ts'

const params = q => new URLSearchParams(q)
const card = (notes, extra = {}) => ({ occupied: true, image_url: 'https://x/c.png', notes, colspan: 1, rowspan: 1, ...extra })
const empty = () => ({ occupied: false, image_url: null, colspan: 1, rowspan: 1 })
// Como a Pokédex compartilhada monta os espaços (binderPages.js): faltando = imagem de reserva, sem carta
const dex = (id, name, has) => ({ name, pokemon_id: id, occupied: has, placeholder: !has, image_url: has ? 'https://x/c.png' : 'https://x/sombra.png', colspan: 1, rowspan: 1 })

test('fichário comum: nome, "com carta" e posição real de cada resultado', () => {
  const folhas = [{ slots: [card('Pikachu'), empty(), null, card('Charizard')] }]
  const byName = filterSlots(folhas, params('name=pika'), 9)
  assert.deepEqual([byName.count, byName.pages[0].slots[0].source], [1, { fi: 0, idx: 0 }])
  assert.equal(filterSlots(folhas, params('status=registered'), 9).count, 2)
  assert.equal(filterSlots(folhas, params('status=unregistered'), 9).count, 1)
})

test('Pokédex: "com carta" não conta os Pokémon que faltam (imagem de reserva)', () => {
  const folhas = [{ slots: [dex(1, 'Bulbasaur', true), dex(2, 'Ivysaur', false), dex(25, 'Pikachu', false)] }]
  assert.equal(filterSlots(folhas, params('status=registered'), 9).count, 1)
  assert.equal(filterSlots(folhas, params('status=unregistered'), 9).count, 2)
})

test('Pokédex: nome, região e número acham o Pokémon mesmo sem carta', () => {
  const folhas = [{ slots: [dex(1, 'Bulbasaur', true), dex(25, 'Pikachu', false), dex(152, 'Chikorita', true)] }]
  assert.equal(filterSlots(folhas, params('name=pika'), 9).count, 1)
  assert.equal(filterSlots(folhas, params('region=Johto'), 9).count, 1)
  assert.equal(filterSlots(folhas, params('min=2&max=151'), 9).count, 1)
  assert.equal(filterSlots(folhas, params('name=pika&status=registered'), 9).count, 0)
})

test('resultados são agrupados em folhas do tamanho do formato', () => {
  const folhas = [{ slots: Array.from({ length: 5 }, () => card('Pikachu')) }]
  assert.deepEqual(filterSlots(folhas, params('name=pikachu'), 2).pages.map(p => p.slots.length), [2, 2, 1])
})

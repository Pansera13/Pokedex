import test from 'node:test'
import assert from 'node:assert/strict'
import { evolutionStages, speciesFacts } from '../src/lib/pokeapi.ts'
import { matchCardzHit } from '../src/lib/cardz.ts'

const node = (name, id, evolves_to = []) => ({ species: { name, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` }, evolves_to })

test('PokéAPI: cadeia linear vira estágios em ordem', () => {
  const chain = node('pichu', 172, [node('pikachu', 25, [node('raichu', 26)])])
  assert.deepEqual(evolutionStages(chain), [[{ id: 172, name: 'pichu' }], [{ id: 25, name: 'pikachu' }], [{ id: 26, name: 'raichu' }]])
})

test('PokéAPI: evolução ramificada (Eevee) junta os ramos no mesmo estágio', () => {
  const chain = node('eevee', 133, [node('vaporeon', 134), node('jolteon', 135), node('flareon', 136)])
  const stages = evolutionStages(chain)
  assert.equal(stages.length, 2)
  assert.deepEqual(stages[1].map(s => s.id), [134, 135, 136])
})

test('PokéAPI: Pokémon sem evolução tem um estágio só; cadeia inválida dá lista vazia', () => {
  assert.deepEqual(evolutionStages(node('tauros', 128)), [[{ id: 128, name: 'tauros' }]])
  assert.deepEqual(evolutionStages(null), [])
})

test('PokéAPI: altura e peso em metro/quilo; lendário e mítico', () => {
  assert.deepEqual(speciesFacts({ height: 4, weight: 60 }, { is_legendary: false, is_mythical: true }), { heightM: 0.4, weightKg: 6, legendary: false, mythical: true })
})

const hit = (id, officialName, collectorNumber, cardLanguage = 'en', setEn = '151') =>
  ({ id, kind: 'card', officialName, name: { en: officialName }, collectorNumber, cardLanguage, setName: { en: setEn } })

test('CardZ: casa nome + número + total + idioma (inglês para cartas ocidentais)', () => {
  const hits = [
    hit('ja', '2023 Pokemon Japanese Sv2a-Pokemon Card 151 Pikachu 025/165', '025/165', 'ja', 'Sv2a-Pokemon Card 151'),
    hit('en', '2023 Pokemon Scarlet & Violet 151 Pikachu 025/165', '025/165', 'en', 'Scarlet & Violet 151'),
    hit('cel', '2021 Pokemon Celebrations Pikachu CEL-005/025', 'CEL-005/025', 'en', 'Celebrations'),
  ]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'PT_BR', setName: '151' })?.id, 'en')
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '025', total: 165, language: 'JA', setName: '151' })?.id, 'ja')
})

test('CardZ: nome diferente, número diferente ou nada encontrado → null', () => {
  const hits = [hit('x', '2023 Pokemon 151 Raichu 026/165', '026/165')]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '26', total: 165, language: 'EN' }), null)
  assert.equal(matchCardzHit(hits, { name: 'Raichu', number: '25', total: 165, language: 'EN' }), null)
  assert.equal(matchCardzHit([], { name: 'Raichu', number: '26', total: 165, language: 'EN' }), null)
})

test('CardZ: mais de uma possível e o set não desempata → null (não chuta)', () => {
  const hits = [
    hit('a', '2023 Pokemon Promo Pikachu 025/165', '025/165', 'en', 'Promo A'),
    hit('b', '2024 Pokemon Promo Pikachu 025/165', '025/165', 'en', 'Promo B'),
  ]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'EN', setName: '151' }), null)
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'EN', setName: 'Promo B' })?.id, 'b')
})

test('CardZ: "ex"/"VMAX" e acentos não atrapalham o nome', () => {
  const hits = [hit('u', '2021 Pokemon Sword & Shield Evolving Skies Full Art/Umbreon Vmax Secret 215/203', '215/203', 'en', 'Sword & Shield Evolving Skies')]
  assert.equal(matchCardzHit(hits, { name: 'Umbreon VMAX', number: '215', total: 203, language: 'EN' })?.id, 'u')
  assert.equal(matchCardzHit([hit('f', '2023 Pokemon Flabébé 090/198', '090/198')], { name: 'Flabébé', number: '90', total: 198, language: 'EN' })?.id, 'f')
})

test('CardZ: idioma "Outro" (chinês, tailandês...) não busca nada', () => {
  const hits = [hit('en', '2023 Pokemon 151 Pikachu 025/165', '025/165')]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'OTHER', setName: '151' }), null)
})

test('CardZ: sem o total do set, só casa se o set também bater', () => {
  const hits = [hit('x', '2023 Pokemon Paldea Evolved Pikachu 025/193', '025/193', 'en', 'Paldea Evolved')]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: null, language: 'EN' }), null)
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: null, language: 'EN', setName: '151' }), null)
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: null, language: 'EN', setName: 'Paldea Evolved' })?.id, 'x')
})

test('CardZ: candidata única de outro set é recusada quando o set é conhecido', () => {
  const hits = [hit('y', '2023 Pokemon Obsidian Flames Pikachu 025/165', '025/165', 'en', 'Obsidian Flames')]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'EN', setName: '151' }), null)
})

test('CardZ: número com prefixo de outro set (SVP-, SV2a-) não casa com número comum', () => {
  const hits = [hit('p', '2023 Pokemon Promo Pikachu SVP-025/165', 'SVP-025/165', 'en', '151')]
  assert.equal(matchCardzHit(hits, { name: 'Pikachu', number: '25', total: 165, language: 'EN', setName: '151' }), null)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePtcglList, formatPtcglList, sameNumber, expandEnergyName, PTCGL_MAX_LINES, groupPtcglLines, namesMatch } from '../src/lib/ptcgl.js'

const LIST = `Pokémon: 7
4 Pikachu ex SVI 57
2 Mew ex MEW 151
1 Pikachu PR-SV 27

Trainer: 6
4 Professor's Research PAF 88
2 Nest Ball SVI 181

Energy: 10
10 Basic {L} Energy SVE 4

Total Cards: 23`

test('lê as linhas do PTCGL com quantidade, nome, sigla e número', () => {
  const { lines, errors } = parsePtcglList(LIST)
  assert.equal(errors.length, 0)
  assert.equal(lines.length, 6)
  assert.deepEqual(
    { quantity: lines[0].quantity, name: lines[0].name, setCode: lines[0].setCode, number: lines[0].number, section: lines[0].section },
    { quantity: 4, name: 'Pikachu ex', setCode: 'SVI', number: '57', section: 'Pokemon' },
  )
  assert.equal(lines[3].name, "Professor's Research")
  assert.equal(lines[3].section, 'Trainer')
  assert.equal(lines[5].section, 'Energy')
  assert.equal(lines[5].name, 'Basic {L} Energy')
})

test('aceita sigla de promo com hífen e guarda o número da linha original', () => {
  const { lines } = parsePtcglList(LIST)
  const promo = lines.find(l => l.setCode === 'PR-SV')
  assert.equal(promo.number, '27')
  assert.equal(promo.lineNo, 4)
})

test('ignora cabeçalhos em inglês e português, totais e linhas vazias', () => {
  const { lines, errors } = parsePtcglList('Pokemon: 1\n\n1 Iono PAL 185\nTreinador: 0\nEnergia: 0\nTotal de cartas: 1\n')
  assert.equal(lines.length, 1)
  assert.equal(errors.length, 0)
  assert.equal(lines[0].section, 'Pokemon')
})

test('linha sem sigla e número vira busca só pelo nome', () => {
  const { lines } = parsePtcglList('3 Rare Candy')
  assert.deepEqual([lines[0].quantity, lines[0].name, lines[0].setCode, lines[0].number], [3, 'Rare Candy', null, null])
})

test('aponta linhas que não são carta (sem quantidade ou quantidade fora de 1–60)', () => {
  const { lines, errors } = parsePtcglList('Pikachu ex SVI 57\n0 Mew MEW 151\n99 Pikachu SVI 57\n2 Mew MEW 151')
  assert.equal(lines.length, 1)
  assert.deepEqual(errors.map(e => e.lineNo), [1, 2, 3])
})

test('aceita quebra de linha do Windows e espaços extras', () => {
  const { lines } = parsePtcglList('Pokémon: 1\r\n  4   Pikachu ex   SVI   57  \r\n')
  assert.deepEqual([lines[0].quantity, lines[0].name, lines[0].setCode, lines[0].number], [4, 'Pikachu ex', 'SVI', '57'])
})

test('gera a lista no formato do PTCGL, separada por tipo, com total', () => {
  const text = formatPtcglList([
    { quantity: 4, name: 'Pikachu ex', setCode: 'SVI', number: '057', category: 'Pokemon' },
    { quantity: 2, name: 'Nest Ball', setCode: 'SVI', number: '181', category: 'Trainer' },
    { quantity: 10, name: 'Basic {L} Energy', setCode: 'SVE', number: '4', category: 'Energy' },
  ])
  assert.equal(text, 'Pokémon: 4\n4 Pikachu ex SVI 57\n\nTrainer: 2\n2 Nest Ball SVI 181\n\nEnergy: 10\n10 Basic {L} Energy SVE 4\n\nTotal Cards: 16')
})

test('ao gerar, carta sem sigla sai só com quantidade e nome; tipo desconhecido vai para Pokémon', () => {
  const text = formatPtcglList([{ quantity: 1, name: 'Carta caseira', setCode: null, number: null, category: null }])
  assert.equal(text, 'Pokémon: 1\n1 Carta caseira\n\nTotal Cards: 1')
})

test('o que é gerado pode ser lido de volta', () => {
  const cards = [
    { quantity: 4, name: 'Pikachu ex', setCode: 'SVI', number: '57', category: 'Pokemon' },
    { quantity: 3, name: 'Iono', setCode: 'PAL', number: '185', category: 'Trainer' },
  ]
  const { lines } = parsePtcglList(formatPtcglList(cards))
  assert.deepEqual(lines.map(l => [l.quantity, l.name, l.setCode, l.number]), [[4, 'Pikachu ex', 'SVI', '57'], [3, 'Iono', 'PAL', '185']])
})

test('compara números de carta ignorando zeros à esquerda e maiúsculas', () => {
  assert.equal(sameNumber('57', '057'), true)
  assert.equal(sameNumber('tg05', 'TG05'), true)
  assert.equal(sameNumber('5', '50'), false)
  assert.equal(sameNumber(null, '1'), false)
})

test('troca os símbolos de energia do PTCGL pelo nome em inglês', () => {
  assert.equal(expandEnergyName('Basic {L} Energy'), 'Basic Lightning Energy')
  assert.equal(expandEnergyName('Basic {D} Energy'), 'Basic Darkness Energy')
  assert.equal(expandEnergyName('Basic {Z} Energy'), 'Basic {Z} Energy')
  assert.equal(expandEnergyName('Pikachu ex'), 'Pikachu ex')
})

test('ignora linha longa demais (nome absurdo) e aponta o motivo', () => {
  const { lines, errors } = parsePtcglList(`4 ${'A'.repeat(200)} SVI 1\n2 Mew ex MEW 151`)
  assert.equal(lines.length, 1)
  assert.equal(errors[0].lineNo, 1)
})

test('lê no máximo PTCGL_MAX_LINES linhas e avisa do resto', () => {
  const text = Array.from({ length: PTCGL_MAX_LINES + 5 }, () => '1 Mew ex MEW 151').join('\n')
  const { lines, errors } = parsePtcglList(text)
  assert.equal(lines.length, PTCGL_MAX_LINES)
  assert.equal(errors.length, 1)
})

test('ao gerar, sigla ou número com quebra de linha ou formato estranho não cria linhas falsas', () => {
  const text = formatPtcglList([{ quantity: 1, name: 'Mew\nex', setCode: 'MEW\n4 Falsa SVI 1', number: '151', category: 'Pokemon' }])
  assert.equal(text, 'Pokémon: 1\n1 Mew ex\n\nTotal Cards: 1')
})

test('agrupa a mesma carta repetida na lista, somando sem passar de 60', () => {
  const { lines } = parsePtcglList('40 Pikachu ex SVI 57\n40 Pikachu ex SVI 057\n2 Mew ex MEW 151\n1 Rare Candy\n2 rare candy')
  const groups = groupPtcglLines(lines)
  assert.deepEqual(groups.map(g => [g.line.name, g.quantity]), [['Pikachu ex', 60], ['Mew ex', 2], ['Rare Candy', 3]])
  assert.equal(groups[0].capped, true)
})

test('compara nomes sem acento, maiúsculas, pontuação ou "Basic" da energia', () => {
  assert.equal(namesMatch('Pikachu ex', 'pikachu EX'), true)
  assert.equal(namesMatch("Boss's Orders", 'Boss’s Orders'), true)
  assert.equal(namesMatch('Basic Lightning Energy', 'Lightning Energy'), true)
  assert.equal(namesMatch('Pokémon Catcher', 'Pokemon Catcher'), true)
  assert.equal(namesMatch("Professor's Research", "Professor's Research (Professor Turo)"), true)
  assert.equal(namesMatch('Pikachu ex', 'Raichu'), false)
  assert.equal(namesMatch('Mew', 'Mewtwo'), false)
})

const LIMITLESS = `Pokémon (19.15)
4.00 Cynthia's Gible DRI 102
4.00 Cynthia's Gabite DRI 103
3.46 Cynthia's Roselia DRI 7
3.00 Cynthia's Garchomp ex DRI 104
2.92 Cynthia's Roserade DRI 8
1.00 Cynthia's Spiritomb DRI 129
0.38 Shaymin DRI 10
0.23 Budew ASC 16
0.08 Psyduck ASC 39
0.08 Relicanth TEF 84

Trainer (32.79)
3.92 Lillie's Determination MEG 119
3.77 Buddy-Buddy Poffin TEF 144
3.69 Poké Pad POR 81
3.31 Boss's Orders MEG 114
3.08 Cynthia's Power Weight DRI 162
2.85 Fighting Gong MEG 116
1.54 Team Rocket's Petrel DRI 176
1.54 Hilda WHT 84
1.46 Premium Power Pro MEG 124
1.31 Night Stretcher ASC 196
1.00 Team Rocket's Watchtower DRI 180
1.00 Judge POR 76
0.92 Switch MEG 130
0.77 Rare Candy MEG 125
0.54 Pokégear 3.0 SVI 186
0.38 Unfair Stamp TWM 165
0.31 Crushing Hammer POR 71
0.31 Forest of Vitality MEG 117
0.31 Battle Cage PFL 85
0.15 Lucian TWM 157
0.15 Secret Box TWM 163
0.08 Surfer SSP 187
0.08 Prime Catcher TEF 157
0.08 Drayton SSP 174
0.08 Special Red Card CRI 82
0.08 Rosa's Encouragement POR 84
0.08 Powerglass SFA 63

Energy (8.08)
3.85 Rocky Fighting Energy POR 87
3.85 Fighting Energy MEE 14
0.38 Neo Upper Energy TEF 162`

test('lê a lista do Limitless: cabeçalho com número entre parênteses e quantidade com média', () => {
  const { lines, errors } = parsePtcglList(LIMITLESS)
  assert.equal(errors.length, 0)
  assert.equal(lines.length, 40)
  const roselia = lines.find(l => l.name === "Cynthia's Roselia")
  assert.deepEqual([roselia.quantity, roselia.average, roselia.setCode, roselia.number, roselia.section], [3, 3.46, 'DRI', '7', 'Pokemon'])
  const pokegear = lines.find(l => l.name === 'Pokégear 3.0')
  assert.deepEqual([pokegear.quantity, pokegear.average, pokegear.setCode, pokegear.number, pokegear.section], [1, 0.54, 'SVI', '186', 'Trainer'])
  assert.equal(lines.find(l => l.name === 'Neo Upper Energy').section, 'Energy')
})

test('média que arredonda para 0 fica com quantidade 0 (entra desmarcada na revisão)', () => {
  const { lines } = parsePtcglList(LIMITLESS)
  const shaymin = lines.find(l => l.name === 'Shaymin')
  assert.deepEqual([shaymin.quantity, shaymin.average], [0, 0.38])
  const total = lines.reduce((sum, l) => sum + l.quantity, 0)
  assert.equal(total, 58) // 18 Pokémon + 32 Treinadores + 8 Energias
  assert.equal(lines.filter(l => l.quantity === 0).length, 17) // 4 Pokémon + 12 Treinadores + 1 Energia
})

test('lista com número inteiro continua sem média; vírgula decimal também vale', () => {
  const { lines } = parsePtcglList('4 Pikachu ex SVI 57\n3,46 Mew ex MEW 151')
  assert.deepEqual([lines[0].quantity, lines[0].average], [4, null])
  assert.deepEqual([lines[1].quantity, lines[1].average], [3, 3.46])
})

test('quantidade inteira 0 continua sendo linha inválida; média 0.00 também', () => {
  const { lines, errors } = parsePtcglList('0 Mew MEW 151\n0.00 Mew MEW 151\n1 Mew MEW 151')
  assert.equal(lines.length, 1)
  assert.deepEqual(errors.map(e => e.lineNo), [1, 2])
})

test('agrupar soma as médias e mantém quantidade 0 de quem arredondou para 0', () => {
  const { lines } = parsePtcglList('0.20 Shaymin DRI 10\n0.20 Shaymin DRI 10\n1.40 Mew MEW 151\n1.40 Mew MEW 151')
  const groups = groupPtcglLines(lines)
  assert.deepEqual(groups.map(g => [g.line.name, g.quantity, g.average]), [['Shaymin', 0, 0.4], ['Mew', 3, 2.8]])
})

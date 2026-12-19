// Simulador de mão inicial (sem acesso ao banco; testado em tests/openingHand.test.js).
// cards: [{ ...carta do deck, quantity, basic: true | false | null }] — null = não deu para saber o estágio

export const HAND_SIZE = 7
// Trava de segurança: com 1 Básico em 60 cartas, 1000 mulligans seguidos é praticamente impossível;
// se acontecer, o resultado diz (capped) em vez de mostrar uma mão sem Básico como se fosse válida
const MAX_MULLIGANS = 1000

// Chance exata de ter ao menos 1 Básico em 7 cartas (hipergeométrica): 1 − C(N−B, 7) / C(N, 7)
// → número de 0 a 1, ou null se o deck tiver menos de 7 cartas
export function chanceOfBasic(deckSize, basics, handSize = HAND_SIZE) {
  if (deckSize < handSize) return null
  let none = 1
  for (let i = 0; i < handSize; i++) none *= Math.max(0, deckSize - basics - i) / (deckSize - i)
  return 1 - none
}

function shuffled(cards, rng) {
  const deck = cards.flatMap(c => Array.from({ length: Math.max(0, c.quantity) }, () => c))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

// Compra 7; sem Básico, embaralha e compra de novo (mulligan, como na regra oficial).
// → { hand, mulligans, noBasics, capped } ou null se o deck tiver menos de 7 cartas
export function drawOpeningHand(cards, rng = Math.random) {
  const total = cards.reduce((sum, c) => sum + Math.max(0, c.quantity), 0)
  if (total < HAND_SIZE) return null
  const noBasics = !cards.some(c => c.basic === true && c.quantity > 0)
  let mulligans = 0
  for (;;) {
    const hand = shuffled(cards, rng).slice(0, HAND_SIZE)
    if (noBasics || hand.some(c => c.basic === true)) return { hand, mulligans, noBasics, capped: false }
    if (mulligans >= MAX_MULLIGANS) return { hand, mulligans, noBasics, capped: true }
    mulligans++
  }
}

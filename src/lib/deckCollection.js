import { isTcgdexId } from './tcgdexId.js'

// A mesma edição pode ocupar várias linhas do deck (idiomas diferentes).
// Distribui as cópias na ordem do deck, sem reutilizar o saldo de outra linha.
export function compareDeck(cards, items) {
  const available = new Map()
  for (const { tcgdex_ref: ref, quantity } of items) {
    if (ref) available.set(ref, (available.get(ref) ?? 0) + quantity)
  }

  const byCard = new Map()
  const wishes = new Map()
  let missing = 0
  let unknown = 0
  for (const card of cards) {
    const ref = card.tcgdex_ref
    if (!isTcgdexId(ref)) {
      unknown += card.quantity
      continue
    }
    const stock = available.get(ref) ?? 0
    const used = Math.min(stock, card.quantity)
    available.set(ref, stock - used)
    const needed = card.quantity - used
    byCard.set(card.id, needed)
    missing += needed
    if (needed && !wishes.has(ref)) {
      wishes.set(ref, {
        tcgdexId: ref, name: card.name, image_url: card.image_url, collection: card.set_name,
      })
    }
  }
  return { byCard, missing, unknown, wishes: [...wishes.values()] }
}

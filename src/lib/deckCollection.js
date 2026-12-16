import { isTcgdexId } from './tcgdexId.js'

export function sourceSelected(item, overrides) {
  const choice = overrides[item.key]
  return typeof choice === 'boolean' ? choice : item.isExcess
}

export function availableCopies(items, loose, overrides) {
  return items.reduce((sum, item) => sum + (sourceSelected(item, overrides) ? item.quantity : 0), loose)
}

// A mesma edição pode ocupar várias linhas (idiomas). O saldo é compartilhado entre elas.
export function compareDeck(cards, items, preferences = []) {
  const settings = new Map(preferences.map(row => [row.card_ref, row]))
  const groups = new Map()
  const sources = new Map()
  for (const card of cards) {
    const valid = isTcgdexId(card.tcgdex_ref)
    const ref = valid ? card.tcgdex_ref : `local:${card.id}`
    if (!groups.has(ref)) {
      const saved = settings.get(ref)
      groups.set(ref, {
        ref, valid, items: [], required: 0, loose: saved?.loose_quantity ?? 0, overrides: saved?.overrides ?? {},
      })
    }
    const group = groups.get(ref)
    group.required += card.quantity
    sources.set(card.id, group)
  }
  for (const item of items) {
    if (item.source !== 'slot') continue
    const group = groups.get(item.tcgdex_ref)
    if (group?.valid) group.items.push(item)
  }
  for (const group of groups.values()) {
    group.items.sort((a, b) => Number(b.isExcess) - Number(a.isExcess))
    group.remaining = availableCopies(group.items, group.loose, group.overrides)
  }

  const byCard = new Map()
  const wishes = new Map()
  let missing = 0
  let unknown = 0
  for (const card of cards) {
    const group = sources.get(card.id)
    const used = Math.min(group.remaining, card.quantity)
    group.remaining -= used
    const needed = card.quantity - used
    if (!group.valid && needed) {
      unknown += needed
      continue
    }
    byCard.set(card.id, needed)
    missing += needed
    if (needed && !wishes.has(group.ref)) {
      wishes.set(group.ref, {
        tcgdexId: group.ref, name: card.name, image_url: card.image_url, collection: card.set_name,
      })
    }
  }
  return { byCard, sources, missing, unknown, wishes: [...wishes.values()] }
}

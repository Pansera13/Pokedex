import { isTcgdexId } from './tcgdexId.ts'

// Origem de cópias de uma carta (um espaço de fichário ou do Excesso) para montar o deck
export type SourceItem = {
  key: string; source: string; tcgdex_ref: string | null; quantity: number; isExcess?: boolean
  where?: string; pageNumber?: number; slotNumber?: number // onde está (tela de origens)
}
export type DeckCardRow = { id: string; tcgdex_ref: string | null; quantity: number; name: string; image_url?: string | null; set_name?: string | null }
export type SourcePreference = { card_ref: string; loose_quantity?: number; overrides?: Record<string, boolean> }
export type CardGroup = {
  ref: string
  valid: boolean
  items: SourceItem[]
  required: number
  loose: number
  overrides: Record<string, boolean>
  remaining: number
}
export type Wish = { tcgdexId: string; name: string; image_url: string | null; collection: string | null }

export function sourceSelected(item: SourceItem, overrides: Record<string, boolean>): boolean {
  const choice = overrides[item.key]
  return typeof choice === 'boolean' ? choice : !!item.isExcess
}

export function availableCopies(items: SourceItem[], loose: number, overrides: Record<string, boolean>): number {
  return items.reduce((sum, item) => sum + (sourceSelected(item, overrides) ? item.quantity : 0), loose)
}

// A mesma edição pode ocupar várias linhas (idiomas). O saldo é compartilhado entre elas.
export function compareDeck(cards: DeckCardRow[], items: SourceItem[], preferences: SourcePreference[] = []) {
  const settings = new Map(preferences.map(row => [row.card_ref, row]))
  const groups = new Map<string, CardGroup>()
  const sources = new Map<string, CardGroup>()
  for (const card of cards) {
    const valid = isTcgdexId(card.tcgdex_ref)
    const ref = valid ? card.tcgdex_ref as string : `local:${card.id}`
    let group = groups.get(ref)
    if (!group) {
      const saved = settings.get(ref)
      group = { ref, valid, items: [], required: 0, loose: saved?.loose_quantity ?? 0, overrides: saved?.overrides ?? {}, remaining: 0 }
      groups.set(ref, group)
    }
    group.required += card.quantity
    sources.set(card.id, group)
  }
  for (const item of items) {
    if (item.source !== 'slot' || !item.tcgdex_ref) continue
    const group = groups.get(item.tcgdex_ref)
    if (group?.valid) group.items.push(item)
  }
  for (const group of groups.values()) {
    group.items.sort((a, b) => Number(!!b.isExcess) - Number(!!a.isExcess))
    group.remaining = availableCopies(group.items, group.loose, group.overrides)
  }

  const byCard = new Map<string, number>()
  const wishes = new Map<string, Wish>()
  let missing = 0
  let unknown = 0
  for (const card of cards) {
    const group = sources.get(card.id) as CardGroup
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
        tcgdexId: group.ref, name: card.name, image_url: card.image_url ?? null, collection: card.set_name ?? null,
      })
    }
  }
  return { byCard, sources, missing, unknown, wishes: [...wishes.values()] }
}

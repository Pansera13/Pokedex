// Regras do "Salvar todas" do scanner em lote (sem acesso ao banco; testadas em tests/batchPlacement.test.js).
// item: { key, quantity, card: { tcgdexId, name, localId, total, pokemonId, collection, language, rarity, image_url } }

const MAX_QUANTITY = 99
// Carta sem tcgdex_id, mas com imagem oficial: ".../sv/sv03.5/166/high.webp" → "sv03.5-166" (igual a tcgdexRefOf)
const TCGDEX_IMAGE = /^https:\/\/assets\.tcgdex\.net\/[a-z-]+\/[^/]+\/([A-Za-z0-9._-]+)\/([A-Za-z0-9]+)(?:\/|$)/

const clampQuantity = q => Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(Number(q)) || 1))
const slotQuantity = q => (Number.isInteger(q) && q > 0 && q <= MAX_QUANTITY ? q : 1)
export const refOf = x => x?.tcgdex_id || x?.tcgdexId || x?.image_url?.match(TCGDEX_IMAGE)?.slice(1, 3).join('-') || x?.image_url || null
const identity = (ref, language) => `${ref}|${language ?? ''}`
const isEmptySlot = s => !!s && !s.occupied && !s.image_url && !s.reserved // null = coberto por mescla; reserved = guardado para uma carta do modelo

export const emptySlot = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })

// "Pikachu · 025/165" (mesmo formato da observação do cadastro)
const notesOf = c => [c.name, c.localId ? `${c.localId}/${c.total ?? '?'}` : null].filter(Boolean).join(' · ') || null

function filledSlot(base, c, now, quantity) {
  const slot = {
    ...base,
    occupied: true,
    image_url: c.image_url ?? null,
    collection: c.collection ?? c.setName ?? null,
    language: c.language ?? null,
    rarity: c.rarity ?? null,
    notes: notesOf(c),
    tcgdex_id: c.tcgdexId ?? null,
    pokemon_id: c.pokemonId ?? null,
    added_at: now,
  }
  if (quantity != null) slot.quantity = quantity
  return slot
}

// Fichário: cada cópia ocupa um espaço vazio (na ordem das folhas); sem espaço, cria folhas cols × rows.
// Excesso: a mesma carta (id + idioma) soma na quantidade do espaço existente, até 99; carta nova ocupa um espaço.
// → { changedPages: [{ id, slots }], newPages: [{ position, slots }],
//     placements: [{ key, pageId | null, newPage | null, slot, merged, capped }] }
export function planBinderPlacement({ pages, items, cols, rows, isExcess, now = new Date().toISOString() }) {
  const size = Math.max(1, cols * rows)
  const work = [...pages]
    .sort((a, b) => a.position - b.position)
    .map(p => ({ id: p.id, position: p.position, slots: [...(p.slots ?? [])], changed: false, isNew: false }))
  const newPages = []
  const placements = []
  let nextPosition = work.reduce((max, p) => Math.max(max, p.position), -1) + 1

  // Excesso: onde cada carta já está
  const existing = new Map()
  if (isExcess) {
    for (const page of work) {
      page.slots.forEach((s, i) => {
        const ref = s && (s.occupied || s.image_url) ? refOf(s) : null
        const key = ref && identity(ref, s.language)
        if (key && !existing.has(key)) existing.set(key, { page, slot: i })
      })
    }
  }

  // Fichário de modelo: a carta vai para a reserva dela (set: mesmo id; Pokédex: mesmo Pokémon), se estiver livre
  function takeReservedSlot(card) {
    const matches = s => !!s?.reserved && !s.occupied && !s.image_url &&
      (s.reserved.tcgdex_id ? s.reserved.tcgdex_id === card.tcgdexId : !!card.pokemonId && s.reserved.pokemon_id === card.pokemonId)
    for (const page of work) {
      const slot = page.slots.findIndex(matches)
      if (slot >= 0) return { page, slot }
    }
    return null
  }

  function takeEmptySlot() {
    for (const page of work) {
      const slot = page.slots.findIndex(isEmptySlot)
      if (slot >= 0) return { page, slot }
    }
    const page = { id: null, position: nextPosition++, slots: Array.from({ length: size }, emptySlot), changed: true, isNew: true }
    work.push(page)
    newPages.push(page)
    return { page, slot: 0 }
  }

  const place = (key, target, merged, capped = false) => placements.push({
    key,
    pageId: target.page.isNew ? null : target.page.id,
    newPage: target.page.isNew ? newPages.indexOf(target.page) : null,
    slot: target.slot,
    merged,
    capped,
  })

  for (const { key, card, quantity } of items) {
    const copies = clampQuantity(quantity)
    if (isExcess) {
      const ref = refOf(card)
      const id = ref && identity(ref, card.language) // sem id nem imagem: não dá para saber se é a mesma carta
      const found = id && existing.get(id)
      if (found) {
        const slot = found.page.slots[found.slot]
        const total = slotQuantity(slot.quantity) + copies
        found.page.slots[found.slot] = { ...slot, quantity: Math.min(MAX_QUANTITY, total) }
        found.page.changed = true
        place(key, found, true, total > MAX_QUANTITY)
        continue
      }
      const target = takeEmptySlot()
      target.page.slots[target.slot] = filledSlot(target.page.slots[target.slot], card, now, copies)
      target.page.changed = true
      if (id) existing.set(id, target)
      place(key, target, false)
      continue
    }
    for (let n = 0; n < copies; n++) {
      const target = takeReservedSlot(card) ?? takeEmptySlot()
      target.page.slots[target.slot] = filledSlot(target.page.slots[target.slot], card, now)
      target.page.changed = true
      place(key, target, false)
    }
  }

  return {
    changedPages: work.filter(p => p.changed && !p.isNew).map(p => ({ id: p.id, slots: p.slots })),
    newPages: newPages.map(p => ({ position: p.position, slots: p.slots })),
    placements,
  }
}

// Pokédex: um registro por cópia. Vira destaque só a 1ª cópia de um Pokémon que ainda não tem destaque
// (featuredIds = Pokémon que já têm). Cartas sem Pokémon (Treinador, Energia) vão para o Excesso.
// → { rows: [linhas de cards], toExcess: [itens] }
export function planPokedexInserts(items, featuredIds) {
  const featured = new Set(featuredIds)
  const rows = []
  const toExcess = []
  for (const it of items) {
    const c = it.card
    if (!c.pokemonId) { toExcess.push(it); continue }
    for (let n = 0; n < clampQuantity(it.quantity); n++) {
      const isFeatured = !featured.has(c.pokemonId)
      if (isFeatured) featured.add(c.pokemonId)
      rows.push({
        pokemon_id: c.pokemonId,
        image_url: c.image_url ?? null,
        collection: c.collection ?? c.setName ?? null,
        language: c.language ?? null,
        rarity: c.rarity ?? null,
        tcgdex_id: c.tcgdexId ?? null,
        notes: notesOf(c),
        is_featured: isFeatured,
      })
    }
  }
  return { rows, toExcess }
}

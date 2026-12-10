import { supabase } from './supabase'

export const DECK_SIZE = 60
export const MAX_COPIES = 4
const MAX_QUANTITY = 99

const RARITY_RANK = { SECRET_RARE: 6, ULTRA_RARE: 5, HOLO_RARE: 4, RARE: 3, UNCOMMON: 2, COMMON: 1 }

export const isBasicEnergy = c => c.category === 'Energy' && c.energy_type !== 'Special'

// Capa do deck: a escolhida pelo dono; senão o Pokémon mais raro (empate: maior HP); senão a 1ª carta
export function pickCover(cards, coverCardId) {
  const chosen = coverCardId && cards.find(c => c.id === coverCardId)
  if (chosen) return chosen
  const pokemon = cards.filter(c => c.category === 'Pokemon' && c.image_url)
  const pool = pokemon.length ? pokemon : cards.filter(c => c.image_url)
  return [...pool].sort((a, b) =>
    (RARITY_RANK[b.rarity] ?? 0) - (RARITY_RANK[a.rarity] ?? 0) || (b.hp ?? 0) - (a.hp ?? 0)
  )[0] ?? null
}

// Total de cartas e avisos das regras oficiais (60 cartas, até 4 cópias exceto Energia básica)
export function deckStats(cards) {
  const total = cards.reduce((sum, c) => sum + c.quantity, 0)
  const copiesByName = new Map()
  for (const c of cards) {
    if (isBasicEnergy(c)) continue
    copiesByName.set(c.name, (copiesByName.get(c.name) ?? 0) + c.quantity)
  }
  const overLimit = [...copiesByName].filter(([, n]) => n > MAX_COPIES).map(([name]) => name)
  return { total, overLimit, isLegal: total === DECK_SIZE && overLimit.length === 0 }
}

const fail = (error, fallback) => error?.message ?? fallback

export async function listMyDecks(userId) {
  const { data, error } = await supabase
    .from('decks')
    .select('id, name, is_public, cover_card_id, created_at, deck_cards(id, name, image_url, category, energy_type, rarity, hp, quantity, created_at)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) return { error: error.message }
  return { decks: data }
}

export async function createDeck(name) {
  const { data, error } = await supabase.from('decks').insert({ name: name.trim() }).select('id').single()
  return error ? { error: error.message } : { id: data.id }
}

export async function renameDeck(deckId, name) {
  const { data, error } = await supabase.from('decks').update({ name: name.trim() }).eq('id', deckId).select('name')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

export async function deleteDeck(deckId) {
  const { data, error } = await supabase.from('decks').delete().eq('id', deckId).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a exclusão.') : null
}

export async function setCover(deckId, cardId) {
  const { data, error } = await supabase.from('decks').update({ cover_card_id: cardId }).eq('id', deckId).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

// Adiciona uma carta vinda da TCGdex; se a mesma versão (id + idioma) já está no deck, soma a quantidade
export async function addCardToDeck(deckId, cards, prefill, quantity = 1) {
  const same = cards.find(c => c.tcgdex_id && c.tcgdex_id === prefill.tcgdexId && c.language === prefill.language)
  if (same) {
    const err = await setCardQuantity(same.id, same.quantity + quantity)
    return err ? { error: err } : { card: { ...same, quantity: Math.min(MAX_QUANTITY, same.quantity + quantity) } }
  }
  const { data, error } = await supabase.from('deck_cards').insert({
    deck_id: deckId,
    tcgdex_id: prefill.tcgdexId ?? null,
    name: prefill.name ?? 'Carta',
    image_url: prefill.image_url ?? null,
    category: prefill.category ?? null,
    energy_type: prefill.energyType ?? null,
    rarity: prefill.rarity ?? null,
    hp: prefill.hp ?? null,
    language: prefill.language ?? null,
    set_name: prefill.setName ?? prefill.collection ?? null,
    local_id: prefill.localId ?? null,
    quantity: Math.min(MAX_QUANTITY, quantity),
  }).select('*').single()
  return error ? { error: error.message } : { card: data, isNew: true }
}

export async function setCardQuantity(cardId, quantity) {
  const q = Math.min(MAX_QUANTITY, quantity)
  const { data, error } = q < 1
    ? await supabase.from('deck_cards').delete().eq('id', cardId).select('id')
    : await supabase.from('deck_cards').update({ quantity: q }).eq('id', cardId).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

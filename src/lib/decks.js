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
    .select('id, name, is_public, cover_card_id, cover_image_url, created_at, deck_cards(id, name, image_url, category, energy_type, rarity, hp, quantity, created_at)')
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

// ── Foto de capa da deckbox (bucket card-images, pasta do usuário)
const COVER_MAX = 900 // px de altura; a foto é reduzida no navegador antes de enviar
// Mesma proporção da frente da caixa em components/Deckbox.jsx (W × H = 128 × 150)
export const COVER_ASPECT = 128 / 150
const COVER_MAX_FILE = 15 * 1024 * 1024

async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file)
  // Recorta do centro no formato da frente da caixa, para a aba da tampa continuar a imagem sem emenda
  const sw = Math.min(bitmap.width, bitmap.height * COVER_ASPECT)
  const sh = sw / COVER_ASPECT
  const height = Math.min(COVER_MAX, Math.round(sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(height * COVER_ASPECT)
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Não foi possível ler a imagem.'))), 'image/webp', 0.85))
}

const coverPath = url => url?.match(/\/card-images\/([^?]+)/)?.[1] ?? null

// Envia a foto e grava no deck; a foto anterior é apagada do Storage. Devolve { url } ou { error }
export async function uploadDeckCover(userId, deck, file) {
  if (!file?.type?.startsWith('image/')) return { error: 'Escolha um arquivo de imagem.' }
  if (file.size > COVER_MAX_FILE) return { error: 'A imagem deve ter no máximo 15 MB.' }
  let blob
  try { blob = await shrinkImage(file) } catch (err) { return { error: err.message } }
  const path = `${userId}/decks/${deck.id}-${Date.now()}.webp`
  const { error: upErr } = await supabase.storage.from('card-images').upload(path, blob, { contentType: 'image/webp' })
  if (upErr) return { error: upErr.message }
  const url = supabase.storage.from('card-images').getPublicUrl(path).data.publicUrl
  const err = await setCoverImage(deck.id, url)
  if (err) {
    await supabase.storage.from('card-images').remove([path])
    return { error: err }
  }
  removeCoverFile(deck.cover_image_url)
  return { url }
}

// Tira a foto (volta para a capa de carta) e apaga o arquivo
export async function clearDeckCover(deck) {
  const err = await setCoverImage(deck.id, null)
  if (!err) removeCoverFile(deck.cover_image_url)
  return err
}

async function setCoverImage(deckId, url) {
  const { data, error } = await supabase.from('decks').update({ cover_image_url: url }).eq('id', deckId).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

function removeCoverFile(url) {
  const path = coverPath(url)
  if (!path) return
  supabase.storage.from('card-images').remove([path]).then(({ error }) => {
    if (error) console.warn('Foto antiga da capa não removida do Storage:', error.message)
  })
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

import { supabase } from './supabase'
import { findLegalReprint, getCardLegality } from './tcgdex'
import { deckFormats, FORMATS, FORMAT_LABELS } from './deckLegality'

export { deckFormats, FORMATS, FORMAT_LABELS }

const LEGALITY_CONCURRENCY = 6

// Busca na TCGdex o `legal` de cada carta do deck (e, se a impressão não for legal, uma reimpressão legal
// com o mesmo nome). → Map tcgdex_id → { standard, expanded, reprint: { standard, expanded } } | null
// Carta que a TCGdex não respondeu fica null ("não verificada"); o resultado vai para deckFormats.
export async function loadDeckLegality(cards) {
  const ids = [...new Set(cards.filter(c => c.tcgdex_id && !isBasicEnergy(c)).map(c => c.tcgdex_id))]
  const result = new Map()
  let next = 0
  async function worker() {
    while (next < ids.length) {
      const id = ids[next++]
      let info
      try { info = await getCardLegality(id) } catch { info = null }
      if (!info) { result.set(id, null); continue }
      const entry = { standard: info.standard, expanded: info.expanded, reprint: { standard: null, expanded: null } }
      for (const f of FORMATS) {
        if (info[f] || !info.name) continue
        // Falha na busca da reimpressão deixa só este formato "não verificado" (null)
        try { entry.reprint[f] = await findLegalReprint(info.name, f, info.gameText, info.hp) } catch { entry[f] = null }
      }
      result.set(id, entry)
    }
  }
  await Promise.all(Array.from({ length: Math.min(LEGALITY_CONCURRENCY, ids.length) }, worker))
  return result
}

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

const CATEGORIES = ['Pokemon', 'Trainer', 'Energy']
const ENERGY_TYPES = ['Normal', 'Basic', 'Special']
const TCGDEX_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/
const text = (value, max) => (value == null ? null : String(value).replace(/\s+/g, ' ').trim().slice(0, max) || null)
const oneOf = (value, list) => (list.includes(value) ? value : null)

// Linha de deck_cards a partir de uma carta da busca (getCardDetails). Os dados vêm da TCGdex:
// só entram com o formato esperado (imagem do servidor da TCGdex, tipo conhecido, textos com tamanho máximo)
function deckCardRow(deckId, prefill, quantity) {
  const hp = Number(prefill.hp)
  return {
    deck_id: deckId,
    tcgdex_id: typeof prefill.tcgdexId === 'string' && TCGDEX_ID.test(prefill.tcgdexId) ? prefill.tcgdexId : null,
    name: text(prefill.name, 120) ?? 'Carta',
    image_url: typeof prefill.image_url === 'string' && prefill.image_url.startsWith('https://assets.tcgdex.net/') ? prefill.image_url.slice(0, 500) : null,
    category: oneOf(prefill.category, CATEGORIES),
    energy_type: oneOf(prefill.energyType, ENERGY_TYPES),
    rarity: text(prefill.rarity, 40),
    hp: Number.isInteger(hp) && hp > 0 && hp < 1000 ? hp : null,
    language: text(prefill.language, 10),
    set_name: text(prefill.setName ?? prefill.collection, 120),
    local_id: text(prefill.localId, 12),
    quantity: Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(quantity) || 1)),
  }
}

// Adiciona uma carta vinda da TCGdex; se a mesma versão (id + idioma) já está no deck, soma a quantidade
export async function addCardToDeck(deckId, cards, prefill, quantity = 1) {
  const same = cards.find(c => c.tcgdex_id && c.tcgdex_id === prefill.tcgdexId && c.language === prefill.language)
  if (same) {
    const err = await setCardQuantity(same.id, same.quantity + quantity)
    return err ? { error: err } : { card: { ...same, quantity: Math.min(MAX_QUANTITY, same.quantity + quantity) } }
  }
  const { data, error } = await supabase.from('deck_cards').insert(deckCardRow(deckId, prefill, quantity)).select('*').single()
  return error ? { error: error.message } : { card: data, isNew: true }
}

// Deck novo já com as cartas (importação do PTCGL). entries: [{ prefill, quantity }].
// A mesma carta em mais de uma linha vira uma linha só. Se as cartas não gravarem, o deck criado é apagado.
export async function createDeckWithCards(name, entries) {
  const merged = new Map()
  for (const { prefill, quantity } of entries) {
    const key = `${prefill.tcgdexId ?? prefill.name}|${prefill.language ?? ''}`
    const prev = merged.get(key)
    merged.set(key, { prefill, quantity: (prev?.quantity ?? 0) + quantity })
  }
  if (!merged.size) return { error: 'Nenhuma carta para gravar.' }
  const { id, error } = await createDeck(name)
  if (error) return { error }
  const rows = [...merged.values()].map(e => deckCardRow(id, e.prefill, e.quantity))
  const { error: cardsError } = await supabase.from('deck_cards').insert(rows)
  if (cardsError) {
    const cleanupError = await deleteDeck(id) // não deixa um deck vazio para trás
    return { error: cleanupError ? `${cardsError.message} Um deck vazio ficou criado; apague-o em Meus decks.` : cardsError.message }
  }
  return { id }
}

export async function setCardQuantity(cardId, quantity) {
  const q = Math.min(MAX_QUANTITY, quantity)
  const { data, error } = q < 1
    ? await supabase.from('deck_cards').delete().eq('id', cardId).select('id')
    : await supabase.from('deck_cards').update({ quantity: q }).eq('id', cardId).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

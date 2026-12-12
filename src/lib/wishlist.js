import { supabase } from './supabase'

// Avisa a página /desejos aberta que a lista mudou (o botão "Quero essa" fica no menu, fora dela)
export const WISHLIST_CHANGED = 'wishlist:changed'

const fail = (error, fallback) => error?.message ?? fallback
const NOTE_MAX = 500
const clip = (s, max) => (s ? String(s).slice(0, max) : null)

// Cartas da lista de desejos de um usuário (o dono ou, se a lista for pública, qualquer pessoa)
export async function listWishlist(userId) {
  const { data, error } = await supabase
    .from('wishlist')
    .select('id, tcgdex_id, name, image_url, collection, rarity, note, obtained_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  return error ? { error: error.message } : { items: data }
}

// Visibilidade da lista. O dono ganha a linha na 1ª visita (privada); para os outros, null = lista privada
export async function getWishlistSettings(userId, isOwner) {
  if (isOwner) {
    const { error } = await supabase.from('wishlist_settings').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true })
    if (error) return { error: error.message }
  }
  const { data, error } = await supabase.from('wishlist_settings').select('id, is_public').eq('id', userId).maybeSingle()
  return error ? { error: error.message } : { settings: data }
}

// Adiciona uma carta vinda da busca (getCardDetails). Já na lista → { duplicate: true }
export async function addToWishlist(prefill) {
  if (!prefill?.tcgdexId) return { error: 'Carta sem identificação da TCGdex.' }
  const { data, error } = await supabase.from('wishlist').insert({
    tcgdex_id: prefill.tcgdexId,
    name: clip(prefill.name, 120) ?? 'Carta',
    image_url: prefill.image_url?.startsWith('https://assets.tcgdex.net/') ? prefill.image_url : null,
    collection: clip(prefill.collection ?? prefill.setName, 120),
    rarity: clip(prefill.rarity, 40),
  }).select('id').single()
  if (error?.code === '23505') return { duplicate: true } // unique (user_id, tcgdex_id)
  if (error) return { error: error.message }
  window.dispatchEvent(new Event(WISHLIST_CHANGED))
  return { id: data.id }
}

// Várias cartas de uma vez (modo set: "adicionar as que faltam"). As que já estão na lista são ignoradas.
// cards: [{ tcgdexId, name, image_url, collection }] → { added } | { error }
export const WISHLIST_BULK_MAX = 300
const TCGDEX_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/ // igual ao check wishlist_tcgdex_id_check do banco
export async function addManyToWishlist(cards) {
  const rows = cards.filter(c => typeof c?.tcgdexId === 'string' && TCGDEX_ID.test(c.tcgdexId)).slice(0, WISHLIST_BULK_MAX).map(c => ({
    tcgdex_id: c.tcgdexId,
    name: clip(c.name, 120) ?? 'Carta',
    image_url: typeof c.image_url === 'string' && c.image_url.startsWith('https://assets.tcgdex.net/') ? c.image_url : null,
    collection: clip(c.collection, 120),
  }))
  if (!rows.length) return { added: 0 }
  const { data, error } = await supabase.from('wishlist')
    .upsert(rows, { onConflict: 'user_id,tcgdex_id', ignoreDuplicates: true })
    .select('id')
  if (error) return { error: error.message }
  window.dispatchEvent(new Event(WISHLIST_CHANGED))
  return { added: data?.length ?? 0 }
}

export async function removeFromWishlist(id) {
  const { data, error } = await supabase.from('wishlist').delete().eq('id', id).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a exclusão.') : null
}

// obtained = true marca como conseguida agora; false volta para "falta"
export async function setObtained(id, obtained) {
  const obtained_at = obtained ? new Date().toISOString() : null
  const { data, error } = await supabase.from('wishlist').update({ obtained_at }).eq('id', id).select('obtained_at')
  if (error || !data?.length) return { error: fail(error, 'O banco não confirmou a alteração.') }
  return { obtained_at: data[0].obtained_at }
}

export async function updateNote(id, note) {
  const value = note.trim() ? note.trim().slice(0, NOTE_MAX) : null
  const { data, error } = await supabase.from('wishlist').update({ note: value }).eq('id', id).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a alteração.') : null
}

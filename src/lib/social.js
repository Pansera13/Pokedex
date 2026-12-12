import { supabase } from './supabase'

// Curtidas e comentários em fichários e decks públicos, e o feed de cartas recentes (docs/sql/add_social.sql).
// target: { type: 'fichario' | 'deck', id }
export const COMMENT_MAX = 500

const fail = (error, fallback) => error?.message ?? fallback
// Tabelas ainda não criadas no banco: as telas escondem a parte social em vez de mostrar erro
const missingTable = error => error?.code === '42P01' || error?.code === 'PGRST205'

async function namesOf(userIds) {
  const ids = [...new Set(userIds)].filter(Boolean)
  if (!ids.length) return new Map()
  const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids)
  return new Map((data ?? []).map(p => [p.id, p.display_name]))
}

// { count, liked } | { unavailable: true } | { error }
export async function getLikes(target, userId) {
  const [all, mine] = await Promise.all([
    supabase.from('likes').select('id', { count: 'exact', head: true }).eq('target_type', target.type).eq('target_id', target.id),
    userId
      ? supabase.from('likes').select('id').eq('target_type', target.type).eq('target_id', target.id).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  if (missingTable(all.error)) return { unavailable: true }
  if (all.error || mine.error) return { error: fail(all.error ?? mine.error, 'Não foi possível ler as curtidas.') }
  return { count: all.count ?? 0, liked: !!mine.data }
}

export async function setLiked(target, liked) {
  const { error } = liked
    ? await supabase.from('likes').insert({ target_type: target.type, target_id: target.id })
    : await supabase.from('likes').delete().eq('target_type', target.type).eq('target_id', target.id)
  // Curtida repetida (dois cliques rápidos) não é erro
  if (error && error.code !== '23505') return fail(error, 'Não foi possível salvar a curtida.')
  return null
}

// Map(target_id → quantidade) para uma lista (Explorar). Conta no banco, um por item (a lista tem no máximo ~50)
export async function likeCounts(type, ids) {
  const results = await Promise.all(ids.map(id =>
    supabase.from('likes').select('id', { count: 'exact', head: true }).eq('target_type', type).eq('target_id', id)))
  return new Map(ids.map((id, i) => [id, results[i].error ? 0 : results[i].count ?? 0]))
}

// Quantos comentários o alvo tem: número | { unavailable } | null (erro)
export async function commentCount(target) {
  const { count, error } = await supabase.from('comments').select('id', { count: 'exact', head: true })
    .eq('target_type', target.type).eq('target_id', target.id)
  if (missingTable(error)) return { unavailable: true }
  return error ? null : count ?? 0
}

// { comments: [{ id, user_id, body, created_at, author }] } | { unavailable } | { error }
export async function listComments(target) {
  const { data, error } = await supabase.from('comments')
    .select('id, user_id, body, created_at')
    .eq('target_type', target.type).eq('target_id', target.id)
    .order('created_at', { ascending: true })
    .limit(200)
  if (missingTable(error)) return { unavailable: true }
  if (error) return { error: error.message }
  const names = await namesOf(data.map(c => c.user_id))
  return { comments: data.map(c => ({ ...c, author: names.get(c.user_id) ?? null })) }
}

export async function addComment(target, body) {
  const text = body.trim().slice(0, COMMENT_MAX)
  if (!text) return { error: 'Escreva alguma coisa.' }
  const { data, error } = await supabase.from('comments')
    .insert({ target_type: target.type, target_id: target.id, body: text })
    .select('id, user_id, body, created_at').single()
  return error ? { error: error.message } : { comment: data }
}

export async function deleteComment(id) {
  const { data, error } = await supabase.from('comments').delete().eq('id', id).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a exclusão.') : null
}

// Cartas adicionadas recentemente na Pokédex por OUTROS usuários (a RLS só libera quem tem perfil público)
export async function recentCards(excludeUserId, limit = 24) {
  let query = supabase.from('cards')
    .select('id, user_id, pokemon_id, image_url, collection, created_at')
    .not('image_url', 'is', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (excludeUserId) query = query.neq('user_id', excludeUserId)
  const { data, error } = await query
  if (error) return { error: error.message }
  const names = await namesOf(data.map(c => c.user_id))
  return { cards: data.map(c => ({ ...c, owner: names.get(c.user_id) ?? null })) }
}

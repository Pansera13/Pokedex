import { supabase } from './supabase.ts'

// Curtidas e comentários em fichários e decks públicos, e o feed de cartas recentes (docs/sql/add_social.sql).
export const COMMENT_MAX = 500

export type SocialTarget = { type: 'fichario' | 'deck'; id: string }
export type Comment = { id: string; user_id: string; body: string; created_at: string; author?: string | null }
type DbError = { code?: string; message: string } | null | undefined

const fail = (error: DbError, fallback: string) => error?.message ?? fallback
// Tabelas ainda não criadas no banco: as telas escondem a parte social em vez de mostrar erro
const missingTable = (error: DbError) => error?.code === '42P01' || error?.code === 'PGRST205'

async function namesOf(userIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds)].filter(Boolean)
  if (!ids.length) return new Map()
  const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids)
  return new Map((data ?? []).map(p => [p.id, p.display_name]))
}

export async function getLikes(target: SocialTarget, userId: string | null | undefined):
  Promise<{ count: number; liked: boolean } | { unavailable: true } | { error: string }> {
  const [all, mine] = await Promise.all([
    supabase.from('likes').select('id', { count: 'exact', head: true }).eq('target_type', target.type).eq('target_id', target.id),
    userId
      ? supabase.from('likes').select('id').eq('target_type', target.type).eq('target_id', target.id).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (missingTable(all.error)) return { unavailable: true }
  if (all.error || mine.error) return { error: fail(all.error ?? mine.error, 'Não foi possível ler as curtidas.') }
  return { count: all.count ?? 0, liked: !!mine.data }
}

export async function setLiked(target: SocialTarget, liked: boolean): Promise<string | null> {
  const { error } = liked
    ? await supabase.from('likes').insert({ target_type: target.type, target_id: target.id })
    : await supabase.from('likes').delete().eq('target_type', target.type).eq('target_id', target.id)
  // Curtida repetida (dois cliques rápidos) não é erro
  if (error && error.code !== '23505') return fail(error, 'Não foi possível salvar a curtida.')
  return null
}

// Map(target_id → quantidade) para uma lista (Explorar). Conta no banco, um por item (a lista tem no máximo ~50)
export async function likeCounts(type: SocialTarget['type'], ids: string[]): Promise<Map<string, number>> {
  const results = await Promise.all(ids.map(id =>
    supabase.from('likes').select('id', { count: 'exact', head: true }).eq('target_type', type).eq('target_id', id)))
  return new Map(ids.map((id, i) => [id, results[i].error ? 0 : results[i].count ?? 0]))
}

// Quantos comentários o alvo tem: número | { unavailable } | null (erro)
export async function commentCount(target: SocialTarget): Promise<number | { unavailable: true } | null> {
  const { count, error } = await supabase.from('comments').select('id', { count: 'exact', head: true })
    .eq('target_type', target.type).eq('target_id', target.id)
  if (missingTable(error)) return { unavailable: true }
  return error ? null : count ?? 0
}

export async function listComments(target: SocialTarget): Promise<{ comments: Comment[] } | { unavailable: true } | { error: string }> {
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

export async function addComment(target: SocialTarget, body: string): Promise<{ comment?: Comment; error?: string }> {
  const text = body.trim().slice(0, COMMENT_MAX)
  if (!text) return { error: 'Escreva alguma coisa.' }
  const { data, error } = await supabase.from('comments')
    .insert({ target_type: target.type, target_id: target.id, body: text })
    .select('id, user_id, body, created_at').single()
  return error ? { error: error.message } : { comment: data }
}

export async function deleteComment(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('comments').delete().eq('id', id).select('id')
  return error || !data?.length ? fail(error, 'O banco não confirmou a exclusão.') : null
}

export type RecentCard = { id: string; user_id: string; pokemon_id: number; image_url: string | null; collection: string | null; created_at: string; owner: string | null }

// Cartas adicionadas recentemente na Pokédex por OUTROS usuários (a RLS só libera quem tem perfil público)
export async function recentCards(excludeUserId: string | null | undefined, limit = 24): Promise<{ cards?: RecentCard[]; error?: string }> {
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

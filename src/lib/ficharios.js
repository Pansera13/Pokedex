import { supabase } from './supabase'

export const POKEDEX_EXTRA = '__pokedex_extra__'
const pendingPokedex = new Map() // userId → promessa em andamento

// Busca o fichário interno da Pokédex (folhas extras + visibilidade) e cria só se não existir.
// Antes usava maybeSingle(): com 2+ cópias ele falhava, o código achava que não existia e criava outra,
// e cada visita gerava cópias novas e privadas. Agora pega sempre a mais antiga e
// compartilha a chamada em andamento (o StrictMode roda o efeito duas vezes).
export function getOrCreatePokedexExtra(userId) {
  if (!pendingPokedex.has(userId)) {
    const promise = findOrCreate(userId).finally(() => pendingPokedex.delete(userId))
    pendingPokedex.set(userId, promise)
  }
  return pendingPokedex.get(userId)
}

async function findOldest(userId) {
  const { data, error } = await supabase
    .from('ficharios')
    .select('id, is_public')
    .eq('user_id', userId)
    .eq('name', POKEDEX_EXTRA)
    .order('created_at', { ascending: true })
    .limit(1)
  return { fichario: data?.[0] ?? null, error }
}

async function findOrCreate(userId) {
  const found = await findOldest(userId)
  if (found.error) return { error: found.error.message }
  if (found.fichario) return { fichario: found.fichario, isNew: false }

  const { data, error } = await supabase
    .from('ficharios')
    .insert({ user_id: userId, name: POKEDEX_EXTRA, is_public: false, cols: 3, rows: 3 })
    .select('id, is_public')
    .single()
  if (!error) return { fichario: data, isNew: true }

  // Outra aba pode ter criado ao mesmo tempo: usa a que já existe
  const retry = await findOldest(userId)
  if (retry.fichario) return { fichario: retry.fichario, isNew: false }
  return { error: error.message }
}

// Exclui um fichário por completo: o fichário, suas folhas (ON DELETE CASCADE no banco)
// e as imagens enviadas para os espaços. Devolve uma mensagem de erro, ou null se deu certo.
export async function deleteFichario(ficharioId) {
  const { data: folhas, error: loadErr } = await supabase
    .from('folhas')
    .select('slots')
    .eq('fichario_id', ficharioId)
  if (loadErr) return loadErr.message

  const paths = (folhas ?? [])
    .flatMap(f => f.slots ?? [])
    .map(slot => slot?.image_url?.match(/\/slot-images\/([^?]+)/)?.[1]) // ignora o "?v=" de cache
    .filter(Boolean)

  // Apaga o fichário primeiro: se falhar, nada foi perdido
  const { data, error } = await supabase.from('ficharios').delete().eq('id', ficharioId).select('id')
  if (error) return error.message
  if (!data?.length) return 'O banco não confirmou a exclusão.'

  // Imagens só saem depois que o banco confirmou; falha aqui deixa arquivo órfão, mas não desfaz a exclusão
  if (paths.length) {
    const { error: storageErr } = await supabase.storage.from('slot-images').remove(paths)
    if (storageErr) console.warn('Imagens do fichário não removidas do Storage:', storageErr.message)
  }
  return null
}

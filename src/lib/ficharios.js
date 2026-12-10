import { supabase } from './supabase'

// Fichários internos: um por usuário, criados sob demanda e fora da lista "Meus Fichários"
export const POKEDEX_EXTRA = '__pokedex_extra__'
export const EXCESSO = '__excesso__'
export const INTERNAL_LABELS = { [EXCESSO]: 'Excesso', [POKEDEX_EXTRA]: 'Pokédex (folhas extras)' }
export const isInternalName = name => typeof name === 'string' && name.startsWith('__')

const pending = new Map() // `${userId}:${name}` → promessa em andamento

// Busca um fichário interno do usuário e cria só se não existir.
// Antes usava maybeSingle(): com 2+ cópias ele falhava, o código achava que não existia e criava outra,
// e cada visita gerava cópias novas e privadas. Agora pega sempre a mais antiga e
// compartilha a chamada em andamento (o StrictMode roda o efeito duas vezes).
export function getOrCreateInternal(userId, name, { cols = 3, rows = 3 } = {}) {
  const key = `${userId}:${name}`
  if (!pending.has(key)) {
    const promise = findOrCreate(userId, name, cols, rows).finally(() => pending.delete(key))
    pending.set(key, promise)
  }
  return pending.get(key)
}

async function findOldest(userId, name) {
  const { data, error } = await supabase
    .from('ficharios')
    .select('id, is_public')
    .eq('user_id', userId)
    .eq('name', name)
    .order('created_at', { ascending: true })
    .limit(1)
  return { fichario: data?.[0] ?? null, error }
}

async function findOrCreate(userId, name, cols, rows) {
  const found = await findOldest(userId, name)
  if (found.error) return { error: found.error.message }
  if (found.fichario) return { fichario: found.fichario, isNew: false }

  const { data, error } = await supabase
    .from('ficharios')
    .insert({ user_id: userId, name, is_public: false, cols, rows })
    .select('id, is_public')
    .single()
  if (!error) return { fichario: data, isNew: true }

  // Outra aba pode ter criado ao mesmo tempo (o índice único barra a segunda): usa a que já existe
  const retry = await findOldest(userId, name)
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

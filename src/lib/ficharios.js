import { supabase } from './supabase'
import { missingView, ownerPage, pageUpdate } from './physicalCard'
import { planMove } from './cardMove'
import { notifyCollectionChanged } from './collectionEvents'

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

// Folhas do dono com o preço pago de cada espaço (view privada; sem ela, só as folhas)
export async function loadOwnerPages(ficharioId) {
  const read = (table, columns) => supabase.from(table).select(columns).eq('fichario_id', ficharioId).order('position', { ascending: true })
  const result = await read('my_physical_pages', 'id, position, slots, slot_purchases')
  if (!result.error) return result.data.map(ownerPage)
  if (!missingView(result.error)) throw result.error
  const plain = await read('folhas', 'id, position, slots')
  if (plain.error) throw plain.error
  return plain.data
}

// Fichário do próprio usuário (qualquer outro: "não encontrado")
export async function loadOwnedBinder(ficharioId, userId) {
  const { data, error } = await supabase.from('ficharios').select('id, user_id, name, cols, rows').eq('id', ficharioId).maybeSingle()
  if (error) throw error
  if (!data || data.user_id !== userId) throw new Error('Fichário não encontrado.')
  return data
}

const SLOT_BUCKET = 'slot-images'
const slotImagePath = url => url?.match(/\/slot-images\/([^?]+)/)?.[1] ?? null
// O espaço ainda é o que a tela mostrava? (outra aba pode ter trocado a carta, mesmo sem foto ou sem id)
const SAME_FIELDS = ['occupied', 'image_url', 'tcgdex_id', 'pokemon_id', 'language', 'notes', 'collection', 'rarity']
const sameCard = (a, b) => !!a && !!b && SAME_FIELDS.every(f => (a[f] ?? null) === (b[f] ?? null)) && (a.quantity ?? 1) === (b.quantity ?? 1)

// Move a carta do espaço `sourceIdx` da folha `sourcePageId` para outro fichário do usuário (ou o Excesso).
// target: { ficharioId } | { excess: true }; choice: { pageId, slot } ou null (automático; ver lib/cardMove.js).
// `expected` = o espaço como a tela o mostrava: se mudou (outra aba), não move.
// Grava o destino e depois a origem; se a origem falhar, desfaz o destino (a carta nunca duplica nem some).
// Foto enviada pelo usuário é copiada para a pasta do destino; a antiga só sai depois que tudo deu certo.
// → { error } | { targetName, merged, sourceKeepsCard }
export async function moveCard(userId, { sourceFicharioId, sourcePageId, sourceIdx, expected, target, choice = null }) {
  let source, dest, sourcePages, destPages
  try {
    source = await loadOwnedBinder(sourceFicharioId, userId)
    if (target.excess) {
      const { fichario, error } = await getOrCreateInternal(userId, EXCESSO, { cols: 3, rows: 3 })
      if (error || !fichario) throw new Error(error ?? 'Não foi possível abrir o Excesso.')
      dest = await loadOwnedBinder(fichario.id, userId)
    } else {
      dest = await loadOwnedBinder(target.ficharioId, userId)
    }
    if (source.name === POKEDEX_EXTRA || dest.name === POKEDEX_EXTRA) throw new Error('A Pokédex não participa de mover cartas.')
    if (source.id === dest.id) throw new Error('Escolha outro fichário de destino.')
    ;[sourcePages, destPages] = await Promise.all([loadOwnerPages(source.id), loadOwnerPages(dest.id)])
  } catch (err) {
    return { error: err?.message ?? 'Não foi possível ler os fichários.' }
  }

  const sourcePage = sourcePages.find(p => p.id === sourcePageId)
  if (!sourcePage || !sameCard(sourcePage.slots[sourceIdx], expected)) {
    return { error: 'Esse espaço mudou desde que a tela foi carregada. Recarregue e tente de novo.' }
  }
  const plan = planMove({
    source: sourcePage, sourceIdx, sourceIsExcess: source.name === EXCESSO,
    targetPages: destPages, targetIsExcess: dest.name === EXCESSO, targetCols: dest.cols ?? 3, targetRows: dest.rows ?? 3, choice,
  })
  if (plan.error) return { error: plan.error }

  // Foto enviada: cópia na pasta do destino (não no caso de somar no Excesso, que mantém a foto que já está lá)
  const oldPath = slotImagePath(sourcePage.slots[sourceIdx].image_url)
  let newPath = null
  const targetSlots = [...plan.target.slots]
  if (oldPath && !plan.merged) {
    const ext = oldPath.match(/\.([A-Za-z0-9]+)$/)?.[1]
    newPath = `${userId}/${dest.id}/${plan.target.pageId ?? `p${plan.target.position}`}/${plan.target.slot}-${Date.now()}${ext ? `.${ext}` : ''}`
    const { error } = await supabase.storage.from(SLOT_BUCKET).copy(oldPath, newPath)
    if (error) return { error: `Não foi possível copiar a foto da carta. ${error.message}` }
    const url = supabase.storage.from(SLOT_BUCKET).getPublicUrl(newPath).data.publicUrl
    targetSlots[plan.target.slot] = { ...targetSlots[plan.target.slot], image_url: url }
  }
  const dropCopy = async () => { if (newPath) await supabase.storage.from(SLOT_BUCKET).remove([newPath]) }

  // 1) destino
  const previousDest = destPages.find(p => p.id === plan.target.pageId)
  let createdPageId = null
  if (plan.target.newPage) {
    const { data, error } = await supabase.from('folhas')
      .insert({ fichario_id: dest.id, position: plan.target.position, ...pageUpdate(targetSlots, { slots: [] }) })
      .select('id').single()
    if (error) { await dropCopy(); return { error: `Não foi possível gravar no destino. ${error.message}` } }
    createdPageId = data.id
  } else {
    const { data, error } = await supabase.from('folhas').update(pageUpdate(targetSlots, previousDest)).eq('id', previousDest.id).select('id')
    if (error || !data?.length) { await dropCopy(); return { error: `Não foi possível gravar no destino. ${error?.message ?? 'O banco não confirmou.'}` } }
  }

  // 2) origem; se falhar, desfaz o destino
  const { data: srcData, error: srcErr } = await supabase.from('folhas').update(pageUpdate(plan.source.slots, sourcePage)).eq('id', sourcePage.id).select('id')
  if (srcErr || !srcData?.length) {
    // A resposta pode ter se perdido com a gravação feita: relê antes de desfazer.
    // Na dúvida, não desfaz (carta repetida dá para apagar; carta sumida não volta).
    const fresh = await loadOwnerPages(source.id).then(ps => ps.find(p => p.id === sourcePage.id)?.slots[sourceIdx], () => undefined)
    if (fresh && sameCard(fresh, plan.source.slots[sourceIdx]) && !sameCard(fresh, expected)) {
      notifyCollectionChanged()
      return { targetName: dest.name, merged: plan.merged, sourceKeepsCard: plan.sourceKeepsCard }
    }
    if (!fresh || !sameCard(fresh, expected)) {
      return { error: 'Não deu para confirmar se a carta saiu da origem. Confira os dois fichários: ela pode ter ficado repetida.' }
    }
    const undo = createdPageId
      ? await supabase.from('folhas').delete().eq('id', createdPageId)
      : await supabase.from('folhas').update(pageUpdate(previousDest.slots, previousDest)).eq('id', previousDest.id)
    await dropCopy()
    const undoMsg = undo.error ? ` Atenção: a carta pode ter ficado nos dois fichários (${undo.error.message}).` : ''
    return { error: `Não foi possível tirar a carta da origem. ${srcErr?.message ?? 'O banco não confirmou.'}${undoMsg}` }
  }

  // 3) a foto antiga só sai se a origem não usa mais (Excesso que ficou com cópias continua com ela)
  // (também quando somou no Excesso: o destino ficou com a foto dele e a origem esvaziou)
  if (oldPath && oldPath !== newPath && !plan.sourceKeepsCard) {
    const { error } = await supabase.storage.from(SLOT_BUCKET).remove([oldPath])
    if (error) console.warn('Foto antiga não removida do Storage:', error.message)
  }
  notifyCollectionChanged()
  return { targetName: dest.name, merged: plan.merged, sourceKeepsCard: plan.sourceKeepsCard }
}

import { supabase } from './supabase'
import { EXCESSO, getOrCreateInternal } from './ficharios'
import { missingView, ownerPage, pageUpdate } from './physicalCard'
import { planBinderPlacement, planPokedexInserts } from './batchPlacement'
import { notifyCollectionChanged } from './collectionEvents'

// "Salvar todas" do scanner em lote.
// destination: { kind: 'pokedex' } | { kind: 'fichario', id } | { kind: 'excesso' }
// → { savedKeys, failed: [{ key, message, remaining? }], movedToExcess (cópias de Treinador/Energia), cappedKeys }
//   remaining = parte das cópias entrou; só essas faltaram (o item fica na fila com essa quantidade)

export const POKEDEX_DESTINATION = { kind: 'pokedex' }

const NOT_CONFIRMED = 'O banco não confirmou a gravação.'

// Folhas do dono com o preço pago de cada espaço (view privada; sem ela, só as folhas)
async function ownerPages(ficharioId) {
  const read = (table, columns) => supabase.from(table).select(columns).eq('fichario_id', ficharioId).order('position', { ascending: true })
  const result = await read('my_physical_pages', 'id, position, slots, slot_purchases')
  if (!result.error) return result.data.map(ownerPage)
  if (!missingView(result.error)) throw result.error
  const plain = await read('folhas', 'id, position, slots')
  if (plain.error) throw plain.error
  return plain.data
}

async function loadBinder(ficharioId, userId) {
  const { data, error } = await supabase.from('ficharios').select('id, user_id, name, cols, rows').eq('id', ficharioId).maybeSingle()
  if (error) throw error
  if (!data || data.user_id !== userId) throw new Error('Fichário não encontrado.')
  return data
}

// Grava os itens num fichário (ou no Excesso). Folha que falhar marca os itens dela como não salvos
async function saveToBinder(binder, items) {
  const pages = await ownerPages(binder.id)
  const { changedPages, newPages, placements } = planBinderPlacement({
    pages, items, cols: binder.cols ?? 3, rows: binder.rows ?? 3, isExcess: binder.name === EXCESSO,
  })
  const previous = new Map(pages.map(p => [p.id, p]))
  const failedPages = new Set()
  const failedNew = new Set()
  let lastError = null
  for (const page of changedPages) {
    // pageUpdate tira o preço pago do JSON público e grava à parte (slot_purchases)
    const { data, error } = await supabase.from('folhas').update(pageUpdate(page.slots, previous.get(page.id))).eq('id', page.id).select('id')
    if (error || !data?.length) { failedPages.add(page.id); lastError = error?.message ?? NOT_CONFIRMED }
  }
  for (const [i, page] of newPages.entries()) {
    const { error } = await supabase.from('folhas').insert({ fichario_id: binder.id, position: page.position, slots: page.slots })
    if (error) { failedNew.add(i); lastError = error.message }
  }
  // Fichário: um placement por cópia, que pode cair em folhas diferentes (uma grava, outra falha)
  const failedPlacement = p => (p.pageId ? failedPages.has(p.pageId) : failedNew.has(p.newPage))
  const savedKeys = []
  const failed = []
  for (const { key } of items) {
    const mine = placements.filter(p => p.key === key)
    const missing = mine.filter(failedPlacement).length
    if (!missing) savedKeys.push(key)
    else failed.push({ key, message: lastError ?? NOT_CONFIRMED, ...(missing < mine.length ? { remaining: missing } : {}) })
  }
  return {
    savedKeys,
    failed,
    cappedKeys: [...new Set(placements.filter(p => p.capped && !failedPlacement(p)).map(p => p.key))],
  }
}

async function saveToExcess(userId, items) {
  const { fichario, error } = await getOrCreateInternal(userId, EXCESSO, { cols: 3, rows: 3 })
  if (error || !fichario) throw new Error(error ?? 'Não foi possível abrir o Excesso.')
  return saveToBinder(await loadBinder(fichario.id, userId), items)
}

async function saveToPokedex(userId, items) {
  const pokemonIds = [...new Set(items.map(i => i.card.pokemonId).filter(Boolean))]
  let featured = []
  if (pokemonIds.length) {
    const { data, error } = await supabase.from('cards').select('pokemon_id').eq('user_id', userId).eq('is_featured', true).in('pokemon_id', pokemonIds)
    if (error) throw error
    featured = data.map(r => r.pokemon_id)
  }
  const { rows, toExcess } = planPokedexInserts(items, featured)
  const pokedexKeys = items.filter(i => i.card.pokemonId).map(i => i.key)
  const result = { savedKeys: [], failed: [], movedToExcess: 0, cappedKeys: [] }
  if (rows.length) {
    const { error } = await supabase.from('cards').insert(rows)
    if (error) result.failed.push(...pokedexKeys.map(key => ({ key, message: error.message })))
    else result.savedKeys.push(...pokedexKeys)
  }
  // Treinador e Energia não entram na Pokédex: vão para o Excesso
  // Erro aqui não pode esconder o que já entrou na Pokédex (senão repetir duplicaria as cartas)
  if (toExcess.length) {
    try {
      const excess = await saveToExcess(userId, toExcess)
      result.savedKeys.push(...excess.savedKeys)
      result.failed.push(...excess.failed)
      result.cappedKeys.push(...excess.cappedKeys)
      result.movedToExcess = toExcess.filter(i => excess.savedKeys.includes(i.key)).reduce((sum, i) => sum + i.quantity, 0)
    } catch (err) {
      const message = `Excesso: ${err?.message ?? NOT_CONFIRMED}`
      result.failed.push(...toExcess.map(i => ({ key: i.key, message })))
    }
  }
  return result
}

export async function saveBatch(userId, destination, items) {
  if (!items.length) return { savedKeys: [], failed: [], movedToExcess: 0, cappedKeys: [] }
  let result
  if (destination.kind === 'pokedex') result = await saveToPokedex(userId, items)
  else if (destination.kind === 'excesso') result = { movedToExcess: 0, ...(await saveToExcess(userId, items)) }
  else if (destination.kind === 'fichario') result = { movedToExcess: 0, ...(await saveToBinder(await loadBinder(destination.id, userId), items)) }
  else throw new Error('Destino desconhecido.')
  if (result.savedKeys.length) notifyCollectionChanged() // telas abertas (e outras abas) releem na hora
  return result
}

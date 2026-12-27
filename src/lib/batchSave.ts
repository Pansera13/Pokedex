import { supabase } from './supabase.ts'
import { EXCESSO, getOrCreateInternal, loadOwnedBinder as loadBinder, loadOwnerPages as ownerPages, asJson, toRow } from './ficharios.ts'
import type { OwnedBinder, OwnerPage } from './ficharios.ts'
import { pageUpdate } from './physicalCard.ts'
import { planBinderPlacement, planPokedexInserts } from './batchPlacement.ts'
import type { BatchItem, Placement } from './batchPlacement.ts'
import { notifyCollectionChanged } from './collectionEvents.ts'

// "Salvar todas" do scanner em lote.
// remaining = parte das cópias entrou; só essas faltaram (o item fica na fila com essa quantidade)

export type BatchDestination = { kind: 'pokedex' } | { kind: 'fichario'; id: string } | { kind: 'excesso' }
export type BatchFailure = { key: string; message: string; remaining?: number }
export type BatchResult = { savedKeys: string[]; failed: BatchFailure[]; movedToExcess: number; cappedKeys: string[] }

export const POKEDEX_DESTINATION: BatchDestination = { kind: 'pokedex' }

const NOT_CONFIRMED = 'O banco não confirmou a gravação.'

// Grava os itens num fichário (ou no Excesso). Folha que falhar marca os itens dela como não salvos
async function saveToBinder(binder: OwnedBinder, items: BatchItem[]): Promise<Omit<BatchResult, 'movedToExcess'>> {
  const pages = await ownerPages(binder.id)
  const { changedPages, newPages, placements } = planBinderPlacement({
    pages, items, cols: binder.cols ?? 3, rows: binder.rows ?? 3, isExcess: binder.name === EXCESSO,
  })
  const previous = new Map<string, OwnerPage>(pages.map(p => [p.id, p]))
  const failedPages = new Set<string>()
  const failedNew = new Set<number>()
  let lastError: string | null = null
  for (const page of changedPages) {
    // pageUpdate tira o preço pago do JSON público e grava à parte (slot_purchases)
    const before = previous.get(page.id) ?? { slots: [] }
    const { data, error } = await supabase.from('folhas').update(toRow(pageUpdate(page.slots, before))).eq('id', page.id).select('id')
    if (error || !data?.length) { failedPages.add(page.id); lastError = error?.message ?? NOT_CONFIRMED }
  }
  for (const [i, page] of newPages.entries()) {
    const { error } = await supabase.from('folhas').insert({ fichario_id: binder.id, position: page.position, slots: asJson(page.slots) })
    if (error) { failedNew.add(i); lastError = error.message }
  }
  // Fichário: um placement por cópia, que pode cair em folhas diferentes (uma grava, outra falha)
  const failedPlacement = (p: Placement) => (p.pageId ? failedPages.has(p.pageId) : failedNew.has(p.newPage as number))
  const savedKeys: string[] = []
  const failed: BatchFailure[] = []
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

async function saveToExcess(userId: string, items: BatchItem[]) {
  const { fichario, error } = await getOrCreateInternal(userId, EXCESSO, { cols: 3, rows: 3 })
  if (error || !fichario) throw new Error(error ?? 'Não foi possível abrir o Excesso.')
  return saveToBinder(await loadBinder(fichario.id, userId), items)
}

async function saveToPokedex(userId: string, items: BatchItem[]): Promise<BatchResult> {
  const pokemonIds = [...new Set(items.map(i => i.card.pokemonId).filter((id): id is number => !!id))]
  let featured: number[] = []
  if (pokemonIds.length) {
    const { data, error } = await supabase.from('cards').select('pokemon_id').eq('user_id', userId).eq('is_featured', true).in('pokemon_id', pokemonIds)
    if (error) throw error
    featured = data.map(r => r.pokemon_id)
  }
  const { rows, toExcess } = planPokedexInserts(items, featured)
  const pokedexKeys = items.filter(i => i.card.pokemonId).map(i => i.key)
  const result: BatchResult = { savedKeys: [], failed: [], movedToExcess: 0, cappedKeys: [] }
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
      result.movedToExcess = toExcess.filter(i => excess.savedKeys.includes(i.key)).reduce((sum, i) => sum + Number(i.quantity), 0)
    } catch (err) {
      const message = `Excesso: ${(err as Error)?.message ?? NOT_CONFIRMED}`
      result.failed.push(...toExcess.map(i => ({ key: i.key, message })))
    }
  }
  return result
}

export async function saveBatch(userId: string, destination: BatchDestination, items: BatchItem[]): Promise<BatchResult> {
  if (!items.length) return { savedKeys: [], failed: [], movedToExcess: 0, cappedKeys: [] }
  let result: BatchResult
  if (destination.kind === 'pokedex') result = await saveToPokedex(userId, items)
  else if (destination.kind === 'excesso') result = { movedToExcess: 0, ...(await saveToExcess(userId, items)) }
  else if (destination.kind === 'fichario') result = { movedToExcess: 0, ...(await saveToBinder(await loadBinder(destination.id, userId), items)) }
  else throw new Error('Destino desconhecido.')
  if (result.savedKeys.length) notifyCollectionChanged() // telas abertas (e outras abas) releem na hora
  return result
}

import { supabase } from './supabase.ts'
import { loadBinderPages } from './binderPages.ts'
import { deleteFichario, toRow } from './ficharios.ts'
import { pageUpdate } from './physicalCard.ts'
import { notifyCollectionChanged } from './collectionEvents.ts'
import { reformatPages } from './binderReformat.ts'
import type { Page, SlotList } from '../types/binder.ts'

// "Duplicar com outro formato": cria um fichário novo (privado) com as cartas do original no formato pedido.
// O original não muda. Fotos enviadas (bucket slot-images) são copiadas para a pasta do fichário novo, para
// a cópia não perder a imagem se o original for excluído. Se algo falhar no meio, a cópia incompleta é apagada.

export const MAX_COLS = 10 // mesmos limites da criação (NewFicharioPage)
export const MAX_ROWS = 20

const BUCKET = 'slot-images'
const slotImagePath = (url: string | null | undefined) => url?.match(/\/slot-images\/([^?]+)/)?.[1] ?? null

export const MAX_NAME = 100

type SourceBinder = { id: string; name: string; user_id: string; cols?: number | null; rows?: number | null }

// copiedPaths recebe cada arquivo copiado, para o chamador apagar se algo falhar depois
async function copyImages(pages: SlotList[], userId: string, newId: string, copiedPaths: string[]): Promise<SlotList[]> {
  const copied = new Map<string, string>() // "folha:espaço" → URL nova
  for (const [p, slots] of pages.entries()) {
    for (const [i, slot] of slots.entries()) {
      const from = slotImagePath(slot?.image_url)
      if (!from) continue
      const ext = from.match(/\.([A-Za-z0-9]+)$/)?.[1]
      const to = `${userId}/${newId}/p${p}/${i}${ext ? `.${ext}` : ''}`
      const { error } = await supabase.storage.from(BUCKET).copy(from, to)
      if (error) throw new Error(`Não foi possível copiar uma foto. ${error.message}`)
      copiedPaths.push(to)
      const url = supabase.storage.from(BUCKET).getPublicUrl(to).data.publicUrl
      copied.set(`${p}:${i}`, `${url}?v=${Date.now()}`)
    }
  }
  return pages.map((slots, p) => slots.map((slot, i) => {
    const url = copied.get(`${p}:${i}`)
    return url && slot ? { ...slot, image_url: url } : slot
  }))
}

// sourcePages: as folhas já lidas (a janela relê na hora de criar). → { id } ou { error }
export async function duplicateWithFormat(fichario: SourceBinder, userId: string, { name, cols, rows, sourcePages }: {
  name: string; cols: number; rows: number; sourcePages?: Page[] | null
}): Promise<{ id?: string; error?: string }> {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols > MAX_COLS || rows > MAX_ROWS) {
    return { error: `Formato inválido: colunas de 1 a ${MAX_COLS} e linhas de 1 a ${MAX_ROWS}.` }
  }
  const trimmed = name?.trim().slice(0, MAX_NAME)
  if (!trimmed) return { error: 'Dê um nome para o fichário novo.' }
  if (trimmed.startsWith('__')) return { error: 'O nome não pode começar com "__".' }

  let pages: SlotList[]
  try {
    // Só fichário comum chega aqui (não a Pokédex): toda folha tem position
    const source = sourcePages ?? await loadBinderPages(fichario, userId) as Page[] | null
    if (!source) throw new Error('As folhas não foram encontradas.') // não cria uma cópia vazia
    pages = reformatPages({ pages: source, oldCols: fichario.cols ?? 3, cols, rows }).pages
  } catch (err) {
    return { error: `Não foi possível ler o fichário. ${(err as Error)?.message ?? ''}`.trim() }
  }

  const { data: created, error: createErr } = await supabase
    .from('ficharios')
    .insert({ user_id: userId, name: trimmed, is_public: false, cols, rows })
    .select('id')
    .single()
  if (createErr) return { error: `Não foi possível criar o fichário. ${createErr.message}` }

  const copiedPaths: string[] = []
  try {
    const withImages = await copyImages(pages, userId, created.id, copiedPaths)
    // pageUpdate tira preço pago e data de compra do JSON público e grava à parte (slot_purchases)
    const rowsToInsert = withImages.map((slots, position) => ({ fichario_id: created.id, position, ...toRow(pageUpdate(slots, { slots: [] })) }))
    const { error } = await supabase.from('folhas').insert(rowsToInsert)
    if (error) throw new Error(`Não foi possível gravar as folhas. ${error.message}`)
    notifyCollectionChanged() // outras abas (lista de fichários, perfil) releem na hora
    return { id: created.id }
  } catch (err) {
    const message = (err as Error).message
    // deleteFichario acha as fotos pelas folhas, que não chegaram a existir: as copiadas saem aqui
    if (copiedPaths.length) {
      const { error: storageErr } = await supabase.storage.from(BUCKET).remove(copiedPaths)
      if (storageErr) console.warn('Fotos copiadas não removidas do Storage:', storageErr.message)
    }
    const cleanupError = await deleteFichario(created.id)
    return { error: cleanupError ? `${message} A cópia incompleta não pôde ser apagada: ${cleanupError}` : message }
  }
}

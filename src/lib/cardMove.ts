import type { Page, Slot, SlotList } from '../types/binder.ts'
import { emptySlot, refOf } from './batchPlacement.ts'

// Mover uma carta para outro fichário ou para o Excesso (sem acesso ao banco; testado em tests/cardMove.test.ts).
// → { error } ou { source: { pageId, slots }, target: { pageId, newPage, position, slot, slots }, merged, sourceKeepsCard }
//   Fichário: vai no espaço escolhido (livre ou reservado) ou, sem escolha, na reserva da própria carta, senão no
//   primeiro livre, senão em folha nova. Excesso: soma na mesma carta + idioma (até 99), senão espaço novo com ×1.
//   Saindo do Excesso com ×N > 1, vai 1 cópia e o Excesso fica com ×(N-1). A origem vazia mantém mescla e reserva.

export type MoveChoice = { pageId: string; slot: number }
// O campo `error` separa os dois casos (com strict, `if (plan.error)` estreita o tipo)
export type MovePlan =
  | { error: string; source?: undefined; target?: undefined; merged?: undefined; sourceKeepsCard?: undefined }
  | {
    error?: undefined
    source: { pageId: string | null; slots: SlotList }
    target: { pageId: string | null; newPage: boolean; position: number; slot: number; slots: SlotList }
    merged: boolean
    sourceKeepsCard: boolean
  }

type Target = { page: Page; slot: number }

const MAX_QUANTITY = 99
const hasCard = (s: Slot | null | undefined): s is Slot => !!s && (s.occupied || !!s.image_url)
const isFree = (s: Slot | null | undefined): s is Slot => !!s && !s.occupied && !s.image_url // reservado também conta (o usuário pode escolher)
const isPlainFree = (s: Slot | null) => isFree(s) && !s.reserved
const identity = (s: Partial<Slot>) => { const ref = refOf(s); return ref ? `${ref}|${s.language ?? ''}` : null }
const reservedFor = (s: Slot | null, card: Partial<Slot>) => isFree(s) && !!s.reserved &&
  (s.reserved.tcgdex_id ? s.reserved.tcgdex_id === card.tcgdex_id : !!card.pokemon_id && s.reserved.pokemon_id === card.pokemon_id)

function findSlot(pages: Page[], test: (s: Slot | null) => boolean): Target | null {
  for (const page of pages) {
    const slot = page.slots.findIndex(test)
    if (slot >= 0) return { page, slot }
  }
  return null
}

export function planMove({ source, sourceIdx, sourceIsExcess = false, targetPages, targetIsExcess, targetCols, targetRows, choice = null }: {
  source: Page
  sourceIdx: number
  sourceIsExcess?: boolean
  targetPages: Page[]
  targetIsExcess: boolean
  targetCols: number
  targetRows: number
  choice?: MoveChoice | null
}): MovePlan {
  const original = source.slots[sourceIdx]
  if (!hasCard(original)) return { error: 'Esse espaço está vazio.' }

  // A carta que sai: tudo, menos posição (mescla), reserva do espaço de origem e quantidade do Excesso
  const { reserved: _reserved, quantity, colspan: _colspan, rowspan: _rowspan, ...moving } = original
  const copies = Number.isInteger(quantity) && (quantity as number) > 0 ? quantity as number : 1
  const sourceKeepsCard = sourceIsExcess && copies > 1
  // Tirando 1 cópia de uma pilha do Excesso, o preço pago fica com a pilha (senão o valor da coleção dobraria)
  const { purchase_price_brl: _price, purchase_date: _date, ...withoutPurchase } = moving
  const data = sourceKeepsCard ? withoutPurchase : moving
  const sourceSlot: Slot = sourceKeepsCard
    ? { ...original, quantity: copies - 1 }
    : { ...emptySlot(), colspan: original.colspan || 1, rowspan: original.rowspan || 1, ...(original.reserved ? { reserved: original.reserved } : {}) }

  const pages: Page[] = [...targetPages].sort((a, b) => a.position - b.position).map(p => ({ ...p, slots: [...p.slots] }))
  const nextPosition = pages.reduce((max, p) => Math.max(max, p.position), -1) + 1
  const newPage = (): Page => ({ id: null, position: nextPosition, slots: Array.from({ length: targetCols * targetRows }, emptySlot) })
  let merged = false
  let target: Target

  if (targetIsExcess) {
    const id = identity(data)
    const existing = id ? findSlot(pages, s => hasCard(s) && identity(s) === id) : null
    if (existing) {
      const slot = existing.page.slots[existing.slot] as Slot
      const total = (Number.isInteger(slot.quantity) ? slot.quantity as number : 1) + 1
      if (total > MAX_QUANTITY) return { error: `O Excesso já tem ${MAX_QUANTITY} dessa carta.` }
      existing.page.slots[existing.slot] = { ...slot, quantity: total }
      target = existing
      merged = true
    } else {
      target = findSlot(pages, isPlainFree) ?? { page: newPage(), slot: 0 }
      const into = target.page.slots[target.slot] as Slot
      target.page.slots[target.slot] = { ...into, ...data, colspan: into.colspan || 1, rowspan: into.rowspan || 1, quantity: 1 }
    }
  } else {
    if (choice) {
      const page = pages.find(p => p.id === choice.pageId)
      const slot = page?.slots[choice.slot]
      if (!page || !isFree(slot)) return { error: 'Esse espaço de destino está ocupado. Escolha um espaço livre.' }
      target = { page, slot: choice.slot }
    } else {
      target = findSlot(pages, s => reservedFor(s, data)) ?? findSlot(pages, isPlainFree) ?? { page: newPage(), slot: 0 }
    }
    const into = target.page.slots[target.slot] as Slot
    // Mantém a mescla e a reserva do espaço de destino
    target.page.slots[target.slot] = { ...into, ...data, colspan: into.colspan || 1, rowspan: into.rowspan || 1 }
  }

  const isNew = target.page.id === null
  return {
    source: { pageId: source.id, slots: source.slots.map((s, i) => (i === sourceIdx ? sourceSlot : s)) },
    target: { pageId: target.page.id, newPage: isNew, position: target.page.position, slot: target.slot, slots: target.page.slots },
    merged,
    sourceKeepsCard,
  }
}

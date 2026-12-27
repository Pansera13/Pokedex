import type { Slot, SlotList } from '../types/binder.ts'

export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG']
export const COMPANIES = ['PSA', 'CGC', 'BGS']
export const GRADES = Array.from({ length: 19 }, (_, i) => 10 - i / 2)

export type Purchase = { purchase_price_brl?: number | null; purchase_date?: string | null }
export type SlotPurchases = Record<number, Purchase>

export function priceDifference(current: number | null | undefined, paid: number | string | null | undefined): number | null {
  if (current == null || paid == null || paid === '' || !Number.isFinite(current)) return null
  const cents = Math.round(Number(paid) * 100)
  return Number.isFinite(cents) ? (Math.round(current * 100) - cents) / 100 : null
}

// Nunca enviar o preço pago ou a data no JSON público de um fichário.
export function pageUpdate(slots: SlotList, previousPage: { slots: SlotList; purchasesEnabled?: boolean }): { slots: SlotList; slot_purchases?: SlotPurchases } {
  const purchases: SlotPurchases = {}
  const visible = slots.map((slot, i) => {
    if (!slot) return null
    const { purchase_price_brl, purchase_date, ...rest } = slot
    if (slot.occupied && (purchase_price_brl != null || purchase_date)) {
      purchases[i] = { purchase_price_brl, purchase_date }
    }
    return rest
  })
  const hadPurchases = previousPage.slots.some(s => s?.purchase_price_brl != null || s?.purchase_date)
  return previousPage.purchasesEnabled || hadPurchases || Object.keys(purchases).length
    ? { slots: visible, slot_purchases: purchases }
    : { slots: visible }
}

export function ownerPage<P extends { slots: SlotList; slot_purchases?: SlotPurchases | null }>({ slot_purchases, ...page }: P) {
  if (!slot_purchases) return page
  return {
    ...page,
    // Uma troca pode ter esvaziado um espaço. Regravar o mapa sem a compra antiga.
    purchasesEnabled: true,
    slots: page.slots.map((slot, i): Slot | null => {
      const purchase = slot_purchases[i]
      if (!slot?.occupied || !purchase) return slot
      return { ...slot, purchase_price_brl: purchase.purchase_price_brl, purchase_date: purchase.purchase_date }
    }),
  }
}

// Antes da migração, preservar as consultas existentes sem pedir colunas inexistentes.
export const missingView = (error: { code?: string } | null | undefined): boolean => ['PGRST205', '42P01'].includes(error?.code ?? '')

export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG']
export const COMPANIES = ['PSA', 'CGC', 'BGS']
export const GRADES = Array.from({ length: 19 }, (_, i) => 10 - i / 2)

export function priceDifference(current, paid) {
  if (current == null || paid == null || paid === '' || !Number.isFinite(current)) return null
  const cents = Math.round(Number(paid) * 100)
  return Number.isFinite(cents) ? (Math.round(current * 100) - cents) / 100 : null
}

// Nunca enviar o preço pago ou a data no JSON público de um fichário.
export function pageUpdate(slots, previousPage) {
  const purchases = {}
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

export function ownerPage({ slot_purchases, ...page }) {
  if (!slot_purchases) return page
  return {
    ...page,
    // Uma troca pode ter esvaziado um espaço. Regravar o mapa sem a compra antiga.
    purchasesEnabled: true,
    slots: page.slots.map((slot, i) => {
      const purchase = slot_purchases[i]
      if (!slot?.occupied || !purchase) return slot
      return { ...slot, purchase_price_brl: purchase.purchase_price_brl, purchase_date: purchase.purchase_date }
    }),
  }
}

// Antes da migração, preservar as consultas existentes sem pedir colunas inexistentes.
export const missingView = error => ['PGRST205', '42P01'].includes(error?.code)

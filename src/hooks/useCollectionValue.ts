import { useEffect, useState } from 'react'
import { getCardPrices, getRates, unitValue } from '../lib/prices.ts'
import type { CollectionEntry, CollectionState } from './useCollection.ts'

const TOP = 10

export type ValuedEntry = CollectionEntry & { value: number }
export type CollectionValueState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok'; total: number; semPreco: number; top: ValuedEntry[]; count: number }

// Valor total da coleção (Pokédex + fichários + Excesso) e as cartas mais valiosas.
// collection: resultado de useCollection · usado no perfil (CollectionValue) e na Home
export function useCollectionValue(collection: CollectionState): CollectionValueState {
  const [state, setState] = useState<CollectionValueState>({ status: 'loading' })

  useEffect(() => {
    if (collection.status !== 'ok') {
      setState(collection.status === 'error' ? { status: 'error', message: collection.message } : { status: 'loading' })
      return
    }
    // Entram todas as cartas da Pokédex (as sem preço contam como "sem preço") e os espaços com id ou valor manual.
    // Sem tcgdex_id salvo, usa o id lido da imagem oficial (tcgdex_ref)
    const items = collection.items
      .filter(i => i.source === 'pokedex' || i.tcgdex_ref || i.manual_value_brl != null)
      .map(i => ({ ...i, tcgdex_id: i.tcgdex_ref }))
    let cancelled = false
    ;(async () => {
      try {
        const [map, rates] = await Promise.all([getCardPrices(items.map(i => i.tcgdex_id)), getRates()])
        const valued = items.map(i => ({ ...i, value: unitValue(i, map, rates) }))
        const priced = valued.filter((i): i is ValuedEntry => i.value != null)
        const total = priced.reduce((s, i) => s + i.value * i.quantity, 0)
        const semPreco = valued.length - priced.length
        const top = [...priced].sort((a, b) => b.value - a.value).slice(0, TOP)
        if (!cancelled) setState({ status: 'ok', total, semPreco, top, count: valued.length })
      } catch (err) {
        if (!cancelled) setState({ status: 'error', message: (err as Error).message })
      }
    })()
    return () => { cancelled = true }
  }, [collection])

  return state
}

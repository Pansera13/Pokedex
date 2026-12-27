import pokemonData from '../data/pokemon.json' with { type: 'json' }
import type { Slot, SlotList } from '../types/binder.ts'
import { normalizeName, pokemonIdFromCardName } from './pokemonNames.ts'

const pokemonById = new Map(pokemonData.map(p => [p.id, p]))

export type FilteredSlot = Slot & { source: { fi: number; idx: number } }

// Filtros do fichário (Excesso e fichários públicos). Testado em tests/slotFilters.test.ts.
// Na Pokédex compartilhada o espaço que falta tem imagem de reserva (placeholder) e pokemon_id:
// não conta como "com carta", mas é achado por nome, região e número.
export function filterSlots(folhas: { slots: SlotList }[], params: URLSearchParams, size: number) {
  const min = Number(params.get('min'))
  const max = Number(params.get('max'))
  const region = params.get('region')
  const name = normalizeName(params.get('name'))
  const collection = params.get('collection')?.trim().toLowerCase()
  const status = params.get('status')
  const pages: { slots: FilteredSlot[] }[] = []
  let count = 0

  folhas.forEach((folha, fi) => {
    folha.slots.forEach((slot, idx) => {
      if (!slot) return // parte coberta de um espaço mesclado
      const occupied = !!(slot.occupied || (slot.image_url && !slot.placeholder))
      if (status === 'registered' && !occupied) return
      if (status === 'unregistered' && occupied) return
      if (collection && (!occupied || !slot.collection?.toLowerCase().includes(collection))) return
      if (name || region || params.has('min') || params.has('max')) {
        if (!occupied && !slot.pokemon_id) return
        const pokemon = pokemonById.get(Number(slot.pokemon_id) || pokemonIdFromCardName(slot.notes) || 0)
        if (name && !normalizeName(pokemon?.name ?? slot.notes).includes(name)) return
        if (region && pokemon?.region !== region) return
        if (params.has('min') && (!pokemon || pokemon.id < min)) return
        if (params.has('max') && (!pokemon || pokemon.id > max)) return
      }

      // A grade de resultados é compacta. Todas as ações usam a posição real.
      if (count % size === 0) pages.push({ slots: [] })
      pages[pages.length - 1].slots.push({ ...slot, colspan: 1, rowspan: 1, source: { fi, idx } })
      count++
    })
  })
  return { pages, count }
}

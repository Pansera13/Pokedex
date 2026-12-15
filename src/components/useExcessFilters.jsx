import { useMemo, useState } from 'react'
import pokemonData from '../data/pokemon.json'
import { normalizeName, pokemonIdFromCardName } from '../lib/pokemonNames'
import FilterPanel from './FilterPanel'

const pokemonById = new Map(pokemonData.map(p => [p.id, p]))

function filterSlots(folhas, params, size) {
  const min = Number(params.get('min'))
  const max = Number(params.get('max'))
  const region = params.get('region')
  const name = normalizeName(params.get('name'))
  const collection = params.get('collection')?.trim().toLowerCase()
  const status = params.get('status')
  const pages = []
  let count = 0

  folhas.forEach((folha, fi) => {
    folha.slots.forEach((slot, idx) => {
      if (!slot) return // parte coberta de um espaço mesclado
      const occupied = !!(slot.occupied || slot.image_url)
      if (status === 'registered' && !occupied) return
      if (status === 'unregistered' && occupied) return
      if (collection && (!occupied || !slot.collection?.toLowerCase().includes(collection))) return
      if (name || region || params.has('min') || params.has('max')) {
        if (!occupied) return
        const pokemon = pokemonById.get(Number(slot.pokemon_id) || pokemonIdFromCardName(slot.notes))
        if (name && !normalizeName(pokemon?.name ?? slot.notes).includes(name)) return
        if (region && pokemon?.region !== region) return
        if (params.has('min') && (!pokemon || pokemon.id < min)) return
        if (params.has('max') && (!pokemon || pokemon.id > max)) return
      }

      // A grade de resultados é compacta. Todas as ações usam a posição real.
      if (count % size === 0) pages.push({ slots: [] })
      pages.at(-1).slots.push({ ...slot, colspan: 1, rowspan: 1, source: { fi, idx } })
      count++
    })
  })
  return { pages, count }
}

export function useExcessFilters(enabled, folhas, size, setCurrentPage) {
  const [params, setParams] = useState(() => new URLSearchParams())
  const [open, setOpen] = useState(false)
  const active = enabled && params.size > 0
  const results = useMemo(() => active ? filterSlots(folhas, params, size) : null, [active, folhas, params, size])
  const collections = useMemo(() => {
    if (!enabled || !open) return []
    const names = folhas.flatMap(f => f.slots.map(s => s?.collection)).filter(Boolean)
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [enabled, open, folhas])

  function change(next) {
    if (next.get('status') === 'all') next.delete('status')
    setParams(next)
    setCurrentPage(1)
  }
  const clear = () => change(new URLSearchParams())
  const controls = enabled && (
    <div className="flex flex-wrap items-center gap-2 text-xs dark:text-gray-100">
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}
        className="rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-700 dark:bg-violet-500">
        Filtros {open ? '▴' : '▾'}
      </button>
      {active && <span role="status">{results.count} {results.count === 1 ? 'espaço' : 'espaços'}</span>}
      {active && !open && <button onClick={clear} className="text-red-600 dark:text-red-400">Limpar filtros</button>}
    </div>
  )
  const panel = enabled && open && (
    <div className="shrink-0 max-h-[35dvh] overflow-auto">
      <FilterPanel searchParams={params} setSearchParams={change} collections={collections}
        hasActiveFilters={active} onClear={clear} showName />
    </div>
  )
  return { active, clear, controls, panel, pages: results?.pages ?? folhas }
}

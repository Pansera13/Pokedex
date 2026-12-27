import { useMemo, useState } from 'react'
import { filterSlots } from '../lib/slotFilters'
import FilterPanel from './FilterPanel'
import type { SlotList } from '../types/binder.ts'

export function useExcessFilters(enabled: boolean, folhas: { slots: SlotList }[], size: number, setCurrentPage: (page: number) => void) {
  const [params, setParams] = useState(() => new URLSearchParams())
  const [open, setOpen] = useState(false)
  const active = enabled && params.size > 0
  const results = useMemo(() => active ? filterSlots(folhas, params, size) : null, [active, folhas, params, size])
  const collections = useMemo(() => {
    if (!enabled || !open) return []
    const names = folhas.flatMap(f => f.slots.map(s => s?.collection)).filter((n): n is string => !!n)
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [enabled, open, folhas])

  function change(next: URLSearchParams) {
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
      {active && results && <span role="status">{results.count} {results.count === 1 ? 'espaço' : 'espaços'}</span>}
      {active && !open && <button onClick={clear} className="text-red-600 dark:text-red-400">Limpar filtros</button>}
    </div>
  )
  const panel = enabled && open && (
    <div className="shrink-0 max-h-[35dvh] overflow-auto">
      <FilterPanel searchParams={params} setSearchParams={change} collections={collections}
        hasActiveFilters={active} onClear={clear} />
    </div>
  )
  return { active, clear, controls, panel, pages: results?.pages ?? folhas }
}

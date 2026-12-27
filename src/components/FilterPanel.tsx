import { LANGUAGES, RARITIES } from '../lib/cardLabels'
import { TYPE_LABELS } from '../lib/galleryFilters'
import type { ChangeEvent } from 'react'
import type { Option } from '../lib/cardLabels.ts'

const REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea']
const types = Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))
const generations = Array.from({ length: 9 }, (_, i) => ({ value: i + 1, label: `${i + 1}ª geração` }))
const regions = REGIONS.map(value => ({ value, label: value }))
const statuses = [{ value: 'registered', label: 'Com carta' }, { value: 'unregistered', label: 'Sem carta' }]
const labelClass = 'block min-w-0 text-xs font-medium text-gray-700 dark:text-gray-300'
const control = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-900 focus:ring-2 focus:ring-blue-300 dark:border-white/15 dark:bg-slate-900 dark:text-gray-100 dark:placeholder-white/50'
const numberControl = control + ' max-sm:px-1 max-sm:[appearance:textfield] max-sm:[&::-webkit-inner-spin-button]:appearance-none'

export default function FilterPanel({ searchParams, setSearchParams, collections, hasActiveFilters, onClear, gallery = false }: {
  searchParams: URLSearchParams; setSearchParams: (next: URLSearchParams) => void; collections: string[]
  hasActiveFilters: boolean; onClear: () => void; gallery?: boolean
}) {
  function bind(key: string) {
    return {
      value: searchParams.get(key) || '',
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const next = new URLSearchParams(searchParams)
        if (e.target.value) next.set(key, e.target.value)
        else next.delete(key)
        setSearchParams(next)
      },
    }
  }

  function select(key: string, title: string, options: (Option | { value: number; label: string })[], empty = 'Todas') {
    return (
      <label className={labelClass}>{title}
        <select aria-label={title} {...bind(key)} className={control}>
          <option value="">{empty}</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    )
  }

  return (
    <div className={`superficie-vidro border border-white/70 rounded-xl p-3 grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-3 items-end dark:border-white/10 backdrop-blur-md ${gallery ? 'lg:grid-cols-5' : 'lg:grid-cols-6'}`}>
      <label className={labelClass}>Pokémon
        <input type="search" aria-label="Nome do Pokémon" {...bind('name')} placeholder="Buscar por nome…" className={control} />
      </label>
      <fieldset className={labelClass}>
        <legend>Número</legend>
        <div className="flex gap-1 items-baseline">
          <input type="number" inputMode="numeric" min="1" max="1025" aria-label="Número mínimo" {...bind('min')} placeholder="1" className={numberControl} />
          <span aria-hidden="true">–</span>
          <input type="number" inputMode="numeric" min="1" max="1025" aria-label="Número máximo" {...bind('max')} placeholder="1025" className={numberControl} />
        </div>
      </fieldset>
      {select('region', 'Região', regions)}
      {gallery && select('generation', 'Geração', generations)}
      {gallery && select('type', 'Tipo', types, 'Todos')}
      <label className={labelClass}>Coleção
        <input type="text" aria-label="Coleção" {...bind('collection')} placeholder="Nome da coleção…" list="collection-suggestions" className={control} />
        <datalist id="collection-suggestions">
          {collections.map(c => <option key={c} value={c} />)}
        </datalist>
      </label>
      {gallery && select('rarity', 'Raridade', RARITIES)}
      {gallery && select('language', 'Idioma', LANGUAGES, 'Todos')}
      {select('status', 'Cartas', statuses)}
      {hasActiveFilters && (
        <button type="button" onClick={onClear}
          className="px-2 py-1.5 text-sm font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 transition-colors dark:text-red-300 dark:border-red-400/40 dark:hover:bg-red-500/10">
          Limpar filtros
        </button>
      )}
    </div>
  )
}

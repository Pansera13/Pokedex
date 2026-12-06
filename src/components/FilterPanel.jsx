const REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea']

export default function FilterPanel({ searchParams, setSearchParams, collections, hasActiveFilters, onClear }) {
  const set = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next)
  }

  return (
    <div className="bg-gray-200 rounded-xl p-4 flex flex-wrap gap-3 items-end">
      {/* Number range */}
      <div className="flex gap-2 items-center">
        <label className="text-xs font-medium text-gray-600">#</label>
        <input
          type="number" min="1" max="1025"
          value={searchParams.get('min') || ''}
          placeholder="1"
          onChange={e => set('min', e.target.value)}
          className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
        <span className="text-gray-400 text-sm">–</span>
        <input
          type="number" min="1" max="1025"
          value={searchParams.get('max') || ''}
          placeholder="1025"
          onChange={e => set('max', e.target.value)}
          className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>

      {/* Region */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Região</label>
        <select
          value={searchParams.get('region') || ''}
          onChange={e => set('region', e.target.value)}
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">Todas</option>
          {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {/* Collection */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Coleção</label>
        <input
          type="text"
          value={searchParams.get('collection') || ''}
          onChange={e => set('collection', e.target.value)}
          placeholder="Nome da coleção…"
          list="collection-suggestions"
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 w-44"
        />
        <datalist id="collection-suggestions">
          {collections.map(c => <option key={c} value={c} />)}
        </datalist>
      </div>

      {/* Status */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Cartas</label>
        <select
          value={searchParams.get('status') || 'all'}
          onChange={e => set('status', e.target.value)}
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="all">Todas</option>
          <option value="registered">Com carta</option>
          <option value="unregistered">Sem carta</option>
        </select>
      </div>

      {/* Clear */}
      {hasActiveFilters && (
        <button
          onClick={onClear}
          className="px-3 py-1.5 text-sm font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
        >
          Limpar filtros
        </button>
      )}
    </div>
  )
}

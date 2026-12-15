const REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea']

export default function FilterPanel({ searchParams, setSearchParams, collections, hasActiveFilters, onClear, showName = false }) {
  const set = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next)
  }

  return (
    <div className="superficie-vidro border border-white/70 rounded-xl p-4 flex flex-wrap gap-3 items-end dark:border-white/10 backdrop-blur-md">
      {showName && (
        <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
          Pokémon
          <input type="search" value={searchParams.get('name') || ''} placeholder="Nome do Pokémon…"
            onChange={e => set('name', e.target.value)}
            className="mt-1 block w-44 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100" />
        </label>
      )}
      {/* Number range */}
      <div className="flex gap-2 items-center">
        <label className="text-xs font-medium text-gray-600 dark:text-gray-300">#</label>
        <input
          type="number" min="1" max="1025"
          aria-label="Número mínimo"
          value={searchParams.get('min') || ''}
          placeholder="1"
          onChange={e => set('min', e.target.value)}
          className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
        />
        <span className="text-gray-400 text-sm dark:text-gray-500">–</span>
        <input
          type="number" min="1" max="1025"
          aria-label="Número máximo"
          value={searchParams.get('max') || ''}
          placeholder="1025"
          onChange={e => set('max', e.target.value)}
          className="w-16 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
        />
      </div>

      {/* Region */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1 dark:text-gray-300">Região</label>
        <select
          aria-label="Região"
          value={searchParams.get('region') || ''}
          onChange={e => set('region', e.target.value)}
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
        >
          <option value="">Todas</option>
          {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {/* Collection */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1 dark:text-gray-300">Coleção</label>
        <input
          type="text"
          aria-label="Coleção"
          value={searchParams.get('collection') || ''}
          onChange={e => set('collection', e.target.value)}
          placeholder="Nome da coleção…"
          list="collection-suggestions"
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 w-44 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
        />
        <datalist id="collection-suggestions">
          {collections.map(c => <option key={c} value={c} />)}
        </datalist>
      </div>

      {/* Status */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1 dark:text-gray-300">Cartas</label>
        <select
          aria-label="Cartas"
          value={searchParams.get('status') || 'all'}
          onChange={e => set('status', e.target.value)}
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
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
          className="px-3 py-1.5 text-sm font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors dark:text-red-400 dark:border-red-400/40 dark:hover:bg-red-500/10"
        >
          Limpar filtros
        </button>
      )}
    </div>
  )
}

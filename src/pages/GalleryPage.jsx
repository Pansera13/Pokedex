import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { supabase } from '../lib/supabase'
import FilterPanel from '../components/FilterPanel'
import PokemonCard from '../components/PokemonCard'
import { useAuth } from '../contexts/AuthContext'
import { useUserSettings } from '../hooks/useUserSettings'

export default function GalleryPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [userSettings, updateUserSettings] = useUserSettings(session?.user?.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const [cardMap, setCardMap] = useState({})
  const [collections, setCollections] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('cards')
        .select('pokemon_id, image_url, collection, is_featured')

      const map = {}
      const colSet = new Set()

      data?.forEach(c => {
        if (c.collection) colSet.add(c.collection)
        if (c.is_featured) {
          map[c.pokemon_id] = { imageUrl: c.image_url, collection: c.collection }
        } else if (!map[c.pokemon_id]) {
          map[c.pokemon_id] = { imageUrl: null, collection: c.collection }
        }
      })

      setCardMap(map)
      setCollections([...colSet].sort())
      setLoading(false)
    }
    load()
  }, [])

  // Filter params
  const minNum = parseInt(searchParams.get('min') || '1')
  const maxNum = parseInt(searchParams.get('max') || '1025')
  const region = searchParams.get('region') || ''
  const collection = searchParams.get('collection') || ''
  const status = searchParams.get('status') || 'all'

  // Grid / pagination params — defaults come from per-user saved settings
  const savedCols = userSettings.pc?.cols ?? 4
  const savedRows = userSettings.pc?.rows ?? 3
  const cols = Math.max(1, Math.min(20, parseInt(searchParams.get('cols') || String(savedCols))))
  const rows = Math.max(1, Math.min(20, parseInt(searchParams.get('rows') || String(savedRows))))
  const perPage = cols * rows
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'))

  const hasActiveFilters =
    region || collection || status !== 'all' || minNum !== 1 || maxNum !== 1025

  const filtered = useMemo(() => {
    return pokemonData.filter(p => {
      if (p.id < minNum || p.id > maxNum) return false
      if (region && p.region !== region) return false
      const card = cardMap[p.id]
      const hasCard = !!card
      if (status === 'registered' && !hasCard) return false
      if (status === 'unregistered' && hasCard) return false
      if (collection && card?.collection !== collection) return false
      return true
    })
  }, [cardMap, minNum, maxNum, region, collection, status])

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, totalPages)

  const pageItems = useMemo(
    () => filtered.slice((currentPage - 1) * perPage, currentPage * perPage),
    [filtered, currentPage, perPage]
  )

  const setPage = (p) => {
    const next = new URLSearchParams(searchParams)
    next.set('page', String(Math.max(1, Math.min(p, totalPages))))
    setSearchParams(next)
  }

  const setGridFormat = (c, r) => {
    const clampedCols = Math.max(1, Math.min(20, c))
    const clampedRows = Math.max(1, Math.min(20, r))
    updateUserSettings({ pc: { cols: clampedCols, rows: clampedRows } })
    const next = new URLSearchParams(searchParams)
    next.set('cols', String(clampedCols))
    next.set('rows', String(clampedRows))
    next.set('page', '1')
    setSearchParams(next)
  }

  const setFilterParams = (next) => {
    next.delete('page')
    setSearchParams(next)
  }

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-gray-50">
      <header className="shrink-0 bg-white shadow-sm">
        <div className="px-4 py-3 flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-900">Pokédex TCG</h1>
          <span className="text-sm text-gray-400 ml-auto">
            {loading ? '...' : `${filtered.length} / 1025`}
          </span>
          <span className="text-sm text-gray-500 hidden sm:block">
            {session?.user?.user_metadata?.display_name}
          </span>
          <button
            onClick={async () => { await supabase.auth.signOut(); navigate('/login') }}
            className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors"
          >
            Sair
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden flex flex-col px-4 py-3 gap-3">
        {/* Filters */}
        <div className="shrink-0">
          <FilterPanel
            searchParams={searchParams}
            setSearchParams={setFilterParams}
            collections={collections}
            hasActiveFilters={!!hasActiveFilters}
            onClear={() => {
              const next = new URLSearchParams()
              if (cols !== 4) next.set('cols', String(cols))
              if (rows !== 3) next.set('rows', String(rows))
              setSearchParams(next)
            }}
          />
        </div>

        {/* Grid format */}
        <div className="shrink-0 bg-gray-200 rounded-xl px-4 py-2.5 flex items-center gap-4">
          <span className="text-xs font-semibold text-gray-600">Formato do fichário:</span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Colunas</span>
            <input
              type="number" min="1" max="20"
              value={cols}
              onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(v, rows) }}
              onWheel={e => e.target.blur()}
              className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <span className="text-gray-400 font-medium">×</span>
            <span className="text-xs text-gray-500">Linhas</span>
            <input
              type="number" min="1" max="20"
              value={rows}
              onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(cols, v) }}
              onWheel={e => e.target.blur()}
              className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <span className="text-xs text-gray-400">= {perPage} cartas por página</span>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
            Carregando...
          </div>
        ) : (
          <>
            {/* Grid */}
            <div className="flex-1 min-h-0 overflow-auto">
              <div className="flex justify-center items-start">
                {filtered.length === 0 ? (
                  <p className="text-gray-400 py-16 text-sm">
                    Nenhum Pokemon encontrado com esses filtros.
                  </p>
                ) : (
                  <div
                    className="grid gap-2"
                    style={{
                      gridTemplateColumns: `repeat(${cols}, 4cm)`,
                      gridAutoRows: '5.59cm', // proporção real da carta (63×88mm)
                    }}
                  >
                    {pageItems.map(pokemon => (
                      <PokemonCard
                        key={pokemon.id}
                        pokemon={pokemon}
                        imageUrl={cardMap[pokemon.id]?.imageUrl}
                        hasCard={!!cardMap[pokemon.id]}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="shrink-0 bg-gray-200 rounded-xl flex items-center justify-center gap-3 py-2 px-4">
                <button
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  ◀ Anterior
                </button>

                <form
                  onSubmit={e => {
                    e.preventDefault()
                    const val = parseInt(e.target.elements.pageNum.value)
                    if (!isNaN(val)) setPage(val)
                  }}
                  className="flex items-center gap-2"
                >
                  <span className="text-sm text-gray-500">Página</span>
                  <input
                    name="pageNum"
                    type="number"
                    min="1"
                    max={totalPages}
                    defaultValue={currentPage}
                    key={currentPage}
                    onBlur={e => setPage(parseInt(e.target.value))}
                    onWheel={e => e.target.blur()}
                    className="w-16 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 shadow-sm"
                  />
                  <span className="text-sm text-gray-500">de {totalPages}</span>
                </form>

                <button
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  className="px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  Próxima ▶
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

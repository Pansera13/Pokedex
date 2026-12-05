import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { supabase } from '../lib/supabase'
import FilterPanel from '../components/FilterPanel'
import PokemonCard from '../components/PokemonCard'

export default function MobileGalleryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [cardMap, setCardMap] = useState({})
  const [collections, setCollections] = useState([])
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)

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

  const minNum = parseInt(searchParams.get('min') || '1')
  const maxNum = parseInt(searchParams.get('max') || '1025')
  const region = searchParams.get('region') || ''
  const collection = searchParams.get('collection') || ''
  const status = searchParams.get('status') || 'all'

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

  const setFilterParams = (next) => {
    setSearchParams(next)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white shadow-sm shrink-0 sticky top-0 z-10">
        <div className="px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors shrink-0"
          >
            ← Início
          </button>
          <h1 className="text-lg font-bold text-gray-900 flex-1 text-center">Pokédex Mobile</h1>
          <span className="text-sm text-gray-400 shrink-0">
            {loading ? '...' : `${filtered.length} / 1025`}
          </span>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={`shrink-0 text-sm font-medium px-3 py-1 rounded-lg border transition-colors ${
              showFilters
                ? 'bg-blue-600 text-white border-blue-600'
                : 'text-gray-600 border-gray-300 hover:bg-gray-100'
            }`}
          >
            Filtros {hasActiveFilters ? '●' : ''}
          </button>
        </div>

        {showFilters && (
          <div className="border-t border-gray-100 px-4 py-3">
            <FilterPanel
              searchParams={searchParams}
              setSearchParams={setFilterParams}
              collections={collections}
              hasActiveFilters={!!hasActiveFilters}
              onClear={() => setSearchParams(new URLSearchParams())}
            />
          </div>
        )}
      </header>

      <div className="flex-1 p-2">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-gray-400 text-sm">
            Carregando...
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-gray-400 py-16 text-sm">
            Nenhum Pokémon encontrado com esses filtros.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filtered.map(pokemon => (
              <div key={pokemon.id} className="aspect-[63/88]">
                <PokemonCard
                  pokemon={pokemon}
                  imageUrl={cardMap[pokemon.id]?.imageUrl}
                  hasCard={!!cardMap[pokemon.id]}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

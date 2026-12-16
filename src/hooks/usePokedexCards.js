import { useCallback, useEffect, useMemo, useState } from 'react'
import { filterGallery } from '../lib/galleryFilters'
import pokemonData from '../data/pokemon.json'
import { supabase } from '../lib/supabase'
import { keepIfSame } from '../lib/collectionEvents'
import { useAutoRefresh } from './useAutoRefresh'

const PAGE = 1000 // limite de linhas por consulta do Supabase

// Cartas da Pokédex do usuário para a galeria (PC e celular), relidas a cada 15 s.
// Filtra pelo usuário: o banco também deixa ler cartas de perfis públicos, que não são dele.
async function loadPokedexCards(userId) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const read = columns => supabase.from('cards')
      .select(columns)
      .eq('user_id', userId)
      .order('id')
      .range(from, from + PAGE - 1)
    const columns = 'id, pokemon_id, image_url, collection, is_featured, rarity, language'
    const result = await read(columns + ', grading_company, grade')
    const { data, error } = result.error?.code === '42703' ? await read(columns) : result
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) break
  }
  const names = new Set(rows.map(c => c.collection).filter(Boolean))
  return { cards: rows, collections: [...names].sort() }
}

export function usePokedexCards(userId, searchParams) {
  const [state, setState] = useState({ cards: [], collections: [], loading: true })
  const reload = useCallback(async ({ isStale }) => {
    const next = await loadPokedexCards(userId)
    if (!isStale()) setState(prev => keepIfSame(prev, { ...next, loading: false }))
  }, [userId])

  useEffect(() => {
    let cancelled = false
    setState(prev => ({ ...prev, loading: true }))
    loadPokedexCards(userId)
      .then(next => { if (!cancelled) setState({ ...next, loading: false }) })
      .catch(() => { if (!cancelled) setState(prev => ({ ...prev, loading: false })) }) // sem rede: tenta de novo em 15 s
    return () => { cancelled = true }
  }, [userId])

  useAutoRefresh(reload, { enabled: !!userId, key: userId })
  const gallery = useMemo(() => filterGallery(pokemonData, state.cards, searchParams), [state.cards, searchParams])
  return { ...gallery, collections: state.collections, loading: state.loading }
}

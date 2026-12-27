import { useCallback, useEffect, useMemo, useState } from 'react'
import { filterGallery } from '../lib/galleryFilters.ts'
import type { GalleryCard } from '../lib/galleryFilters.ts'
import pokemonData from '../data/pokemon.json' with { type: 'json' }
import { supabase } from '../lib/supabase.ts'
import { keepIfSame } from '../lib/collectionEvents.ts'
import { useAutoRefresh } from './useAutoRefresh.ts'
import type { Reload } from './useAutoRefresh.ts'

const PAGE = 1000 // limite de linhas por consulta do Supabase

export type PokedexCard = GalleryCard & { id: string }
type CardsState = { cards: PokedexCard[]; collections: string[]; loading: boolean }

// Cartas da Pokédex do usuário para a galeria (PC e celular), relidas a cada 15 s.
// Filtra pelo usuário: o banco também deixa ler cartas de perfis públicos, que não são dele.
async function loadPokedexCards(userId: string): Promise<Omit<CardsState, 'loading'>> {
  const rows: PokedexCard[] = []
  const columns = 'id, pokemon_id, image_url, collection, is_featured, rarity, language'
  for (let from = 0; ; from += PAGE) {
    const result = await supabase.from('cards').select(`${columns}, grading_company, grade`).eq('user_id', userId).order('id').range(from, from + PAGE - 1)
    // Banco sem as colunas de graduação (antes da migração): lê sem elas
    const { data, error } = result.error?.code === '42703'
      ? await supabase.from('cards').select(columns).eq('user_id', userId).order('id').range(from, from + PAGE - 1)
      : result
    if (error) throw error
    rows.push(...(data as PokedexCard[]))
    if ((data ?? []).length < PAGE) break
  }
  const names = new Set(rows.map(c => c.collection).filter((n): n is string => !!n))
  return { cards: rows, collections: [...names].sort() }
}

export function usePokedexCards(userId: string | null | undefined, searchParams: URLSearchParams) {
  const [state, setState] = useState<CardsState>({ cards: [], collections: [], loading: true })
  const reload = useCallback<Reload>(async ({ isStale }) => {
    if (!userId) return
    const next = await loadPokedexCards(userId)
    if (!isStale()) setState(prev => keepIfSame(prev, { ...next, loading: false }))
  }, [userId])

  useEffect(() => {
    let cancelled = false
    if (!userId) { setState(prev => ({ ...prev, loading: false })); return } // sem usuário: nada para carregar
    setState(prev => ({ ...prev, loading: true }))
    loadPokedexCards(userId)
      .then(next => { if (!cancelled) setState({ ...next, loading: false }) })
      .catch(() => { if (!cancelled) setState(prev => ({ ...prev, loading: false })) }) // sem rede: tenta de novo em 15 s
    return () => { cancelled = true }
  }, [userId])

  useAutoRefresh(reload, { enabled: !!userId, key: userId ?? '' })
  const gallery = useMemo(() => filterGallery(pokemonData, state.cards, searchParams), [state.cards, searchParams])
  return { ...gallery, collections: state.collections, loading: state.loading }
}

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { keepIfSame } from '../lib/collectionEvents'
import { useAutoRefresh } from './useAutoRefresh'

const PAGE = 1000 // limite de linhas por consulta do Supabase

// Cartas da Pokédex do usuário para a galeria (PC e celular), relidas a cada 15 s.
// Filtra pelo usuário: o banco também deixa ler cartas de perfis públicos, que não são dele.
// cardMap: { [pokemon_id]: { imageUrl (só da carta destaque), collection } } · collections: nomes em ordem
async function loadPokedexCards(userId) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const read = columns => supabase.from('cards')
      .select(columns)
      .eq('user_id', userId)
      .order('id')
      .range(from, from + PAGE - 1)
    const columns = 'id, pokemon_id, image_url, collection, is_featured'
    const result = await read(columns + ', grading_company, grade')
    const { data, error } = result.error?.code === '42703' ? await read(columns) : result
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) break
  }
  const cardMap = {}
  const names = new Set()
  for (const c of rows) {
    if (c.collection) names.add(c.collection)
    if (c.is_featured) cardMap[c.pokemon_id] = { imageUrl: c.image_url, collection: c.collection, grading_company: c.grading_company, grade: c.grade }
    else if (!cardMap[c.pokemon_id]) cardMap[c.pokemon_id] = { imageUrl: null, collection: c.collection }
  }
  return { cardMap, collections: [...names].sort() }
}

export function usePokedexCards(userId) {
  const [state, setState] = useState({ cardMap: {}, collections: [], loading: true })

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
  return state
}

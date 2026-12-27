import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.ts'
import { EXCESSO, INTERNAL_LABELS, POKEDEX_EXTRA, isInternalName, slotsOf } from '../lib/ficharios.ts'
import { safeQuantity, tcgdexRefOf } from '../lib/prices.ts'
import { pokemonNameById, pokemonIdFromName } from '../lib/pokemonNames.ts'
import { keepIfSame } from '../lib/collectionEvents.ts'
import { useAutoRefresh } from './useAutoRefresh.ts'

// Cartas da Pokédex + espaços ocupados de todos os fichários do usuário (inclusive Excesso), num formato só.
export type CollectionEntry = {
  key: string
  source: 'pokedex' | 'slot'
  label: string
  where: string
  image_url: string | null
  collection: string | null
  rarity: string | null
  language: string | null
  tcgdex_id: string | null
  tcgdex_ref: string | null // id salvo ou lido da imagem
  manual_value_brl: number | null
  quantity: number
  pokemon_id: number | null
  pokemon_ref: number | null // id salvo ou lido da observação
  created_at: string | null
  isExcess?: boolean
  pageNumber?: number
  slotNumber?: number
}
export type CollectionState =
  | { status: 'loading'; items: CollectionEntry[]; message?: undefined; binderCount?: undefined }
  | { status: 'ok'; items: CollectionEntry[]; binderCount: number; message?: undefined }
  | { status: 'error'; items: CollectionEntry[]; message: string; binderCount?: undefined }

const pokemonLabel = (id: number | null | undefined) => (id ? pokemonNameById.get(id) : undefined)
const PAGE = 1000 // limite de linhas por consulta do Supabase

async function loadAllCards(userId: string) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('cards')
      .select('id, pokemon_id, image_url, collection, rarity, language, tcgdex_id, manual_value_brl, created_at')
      .eq('user_id', userId)
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

async function loadCollection(userId: string, includePokedex: boolean): Promise<{ items: CollectionEntry[]; binderCount: number }> {
  const binders = supabase.from('ficharios').select('id, name').eq('user_id', userId)
  const [cards, fichRes] = await Promise.all([
    includePokedex ? loadAllCards(userId) : [],
    includePokedex ? binders : binders.neq('name', POKEDEX_EXTRA),
  ])
  if (fichRes.error) throw fichRes.error

  const items: CollectionEntry[] = cards.map(c => {
    const item = {
      key: `c:${c.id}`, source: 'pokedex' as const, label: pokemonLabel(c.pokemon_id) ?? 'Carta', where: 'Pokédex',
      image_url: c.image_url, collection: c.collection, rarity: c.rarity, language: c.language,
      tcgdex_id: c.tcgdex_id, manual_value_brl: c.manual_value_brl, quantity: 1,
      pokemon_id: c.pokemon_id, pokemon_ref: c.pokemon_id, created_at: c.created_at,
    }
    return { ...item, tcgdex_ref: tcgdexRefOf(item) }
  })

  const fichNames = new Map(fichRes.data.map(f => [f.id, isInternalName(f.name) ? (INTERNAL_LABELS[f.name] ?? 'Fichário') : f.name]))
  if (fichNames.size) {
    const { data: folhas, error } = await supabase.from('folhas').select('id, fichario_id, position, slots')
      .in('fichario_id', [...fichNames.keys()]).order('position').order('id')
    if (error) throw error
    const excessIds = new Set(fichRes.data.filter(f => f.name === EXCESSO).map(f => f.id))
    const pageNumbers = new Map<string, number>()
    for (const folha of folhas) {
      // Posições podem ter lacunas depois de excluir uma folha.
      const pageNumber = (pageNumbers.get(folha.fichario_id) ?? 0) + 1
      pageNumbers.set(folha.fichario_id, pageNumber)
      slotsOf(folha.slots).forEach((sl, i) => {
        // null = célula coberta por mescla; sem imagem nem dados = espaço vazio
        if (!sl || !(sl.image_url || sl.tcgdex_id || sl.collection || sl.manual_value_brl != null || sl.condition || sl.grading_company)) return
        const pokemonRef = sl.pokemon_id ?? pokemonIdFromName(sl.notes)
        const item = {
          key: `f:${folha.id}:${i}`, source: 'slot' as const, label: pokemonLabel(pokemonRef) ?? sl.collection ?? 'Carta',
          isExcess: excessIds.has(folha.fichario_id), pageNumber, slotNumber: i + 1,
          where: fichNames.get(folha.fichario_id) ?? '', image_url: sl.image_url ?? null, collection: sl.collection ?? null,
          rarity: sl.rarity ?? null, language: sl.language ?? null, tcgdex_id: sl.tcgdex_id ?? null,
          manual_value_brl: sl.manual_value_brl ?? null, quantity: safeQuantity(sl.quantity),
          pokemon_id: sl.pokemon_id ?? null, pokemon_ref: pokemonRef, created_at: sl.added_at ?? null,
        }
        items.push({ ...item, tcgdex_ref: tcgdexRefOf(item) })
      })
    }
  }
  return { items, binderCount: fichRes.data.filter(f => !isInternalName(f.name)).length }
}

export function useCollection(userId: string | null | undefined, { includePokedex = true } = {}): CollectionState {
  const [state, setState] = useState<CollectionState>({ status: 'loading', items: [] })
  useEffect(() => {
    if (!userId) { setState({ status: 'error', items: [], message: 'Entre na sua conta para ver a coleção.' }); return }
    let cancelled = false
    setState({ status: 'loading', items: [] })
    loadCollection(userId, includePokedex)
      .then(data => { if (!cancelled) setState({ status: 'ok', ...data }) })
      .catch((err: Error) => { if (!cancelled) setState({ status: 'error', items: [], message: err.message }) })
    return () => { cancelled = true }
  }, [userId, includePokedex])

  // Relê a cada 15 s: valor, estatísticas, medalhas e sets acompanham cartas novas sem recarregar a página.
  // Falha passageira mantém o que já está na tela
  useAutoRefresh(async ({ isStale }) => {
    if (!userId) return
    const data = await loadCollection(userId, includePokedex)
    if (!isStale()) setState(prev => keepIfSame<CollectionState>(prev, { status: 'ok', ...data }))
  }, { enabled: !!userId, key: `${userId}:${includePokedex}` })
  return state
}

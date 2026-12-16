import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EXCESSO, INTERNAL_LABELS, POKEDEX_EXTRA, isInternalName } from '../lib/ficharios'
import { safeQuantity, tcgdexRefOf } from '../lib/prices'
import { pokemonNameById, pokemonIdFromName } from '../lib/pokemonNames'
import { keepIfSame } from '../lib/collectionEvents'
import { useAutoRefresh } from './useAutoRefresh'

const pokemonById = pokemonNameById
// Pokémon de um espaço sem pokemon_id: observação no formato "Bulbasaur · 166/165"
const pokemonFromNotes = notes => pokemonIdFromName(notes)

// Cartas da Pokédex + espaços ocupados de todos os fichários do usuário (inclusive Excesso), num formato só.
// item: { key, source: 'pokedex' | 'slot', label, where, image_url, collection, rarity, language,
//         tcgdex_id, tcgdex_ref (id salvo ou lido da imagem), manual_value_brl, quantity, pokemon_id,
//         pokemon_ref (id salvo ou lido da observação), created_at (quando disponível) }
const PAGE = 1000 // limite de linhas por consulta do Supabase

async function loadAllCards(userId) {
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

async function loadCollection(userId, includePokedex) {
  const binders = supabase.from('ficharios').select('id, name').eq('user_id', userId)
  const [cards, fichRes] = await Promise.all([
    includePokedex ? loadAllCards(userId) : [],
    includePokedex ? binders : binders.neq('name', POKEDEX_EXTRA),
  ])
  if (fichRes.error) throw fichRes.error

  const items = cards.map(c => ({
    key: `c:${c.id}`, source: 'pokedex', label: pokemonById.get(c.pokemon_id) ?? 'Carta', where: 'Pokédex',
    image_url: c.image_url, collection: c.collection, rarity: c.rarity, language: c.language,
    tcgdex_id: c.tcgdex_id, manual_value_brl: c.manual_value_brl, quantity: 1,
    pokemon_id: c.pokemon_id, pokemon_ref: c.pokemon_id, created_at: c.created_at,
  })).map(i => ({ ...i, tcgdex_ref: tcgdexRefOf(i) }))

  const fichNames = new Map(fichRes.data.map(f => [f.id, isInternalName(f.name) ? (INTERNAL_LABELS[f.name] ?? 'Fichário') : f.name]))
  if (fichNames.size) {
    const { data: folhas, error } = await supabase.from('folhas').select('id, fichario_id, position, slots')
      .in('fichario_id', [...fichNames.keys()]).order('position').order('id')
    if (error) throw error
    const excessIds = new Set(fichRes.data.filter(f => f.name === EXCESSO).map(f => f.id))
    const pageNumbers = new Map()
    for (const folha of folhas) {
      // Posições podem ter lacunas depois de excluir uma folha.
      const pageNumber = (pageNumbers.get(folha.fichario_id) ?? 0) + 1
      pageNumbers.set(folha.fichario_id, pageNumber)
      const slots = folha.slots ?? []
      slots.forEach((sl, i) => {
        // null = célula coberta por mescla; sem imagem nem dados = espaço vazio
        if (!sl || !(sl.image_url || sl.tcgdex_id || sl.collection || sl.manual_value_brl != null || sl.condition || sl.grading_company)) return
        const pokemonRef = sl.pokemon_id ?? pokemonFromNotes(sl.notes)
        const item = {
          key: `f:${folha.id}:${i}`, source: 'slot', label: pokemonById.get(pokemonRef) ?? sl.collection ?? 'Carta',
          isExcess: excessIds.has(folha.fichario_id), pageNumber, slotNumber: i + 1,
          where: fichNames.get(folha.fichario_id), image_url: sl.image_url, collection: sl.collection,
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

// { status: 'loading' | 'ok' | 'error', items, message }
export function useCollection(userId, { includePokedex = true } = {}) {
  const [state, setState] = useState({ status: 'loading', items: [] })
  useEffect(() => {
    if (!userId) { setState({ status: 'error', items: [], message: 'Entre na sua conta para ver a coleção.' }); return }
    let cancelled = false
    setState({ status: 'loading', items: [] })
    loadCollection(userId, includePokedex)
      .then(data => { if (!cancelled) setState({ status: 'ok', ...data }) })
      .catch(err => { if (!cancelled) setState({ status: 'error', items: [], message: err.message }) })
    return () => { cancelled = true }
  }, [userId, includePokedex])

  // Relê a cada 15 s: valor, estatísticas, medalhas e sets acompanham cartas novas sem recarregar a página.
  // Falha passageira mantém o que já está na tela
  useAutoRefresh(async ({ isStale }) => {
    const data = await loadCollection(userId, includePokedex)
    if (!isStale()) setState(prev => keepIfSame(prev, { status: 'ok', ...data }))
  }, { enabled: !!userId, key: `${userId}:${includePokedex}` })
  return state
}

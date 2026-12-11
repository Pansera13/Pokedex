import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { INTERNAL_LABELS, isInternalName } from '../lib/ficharios'
import { safeQuantity } from '../lib/prices'
import pokemonData from '../data/pokemon.json'

const pokemonById = new Map(pokemonData.map(p => [p.id, p.name]))
// "Nidoran♀" → "nidoranf" (igual a "Nidoran F" do pokemon.json)
const normalize = s => String(s ?? '').replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
// Nome completo e, para formas ("Giratina Altered", "Lycanroc Midday"), também só a 1ª palavra
const pokemonByName = new Map()
for (const p of pokemonData) pokemonByName.set(normalize(p.name), p.id)
for (const p of pokemonData) {
  const first = p.name.split(' ')[0]
  if (p.name.includes(' ') && first.length >= 5 && !pokemonByName.has(normalize(first))) pokemonByName.set(normalize(first), p.id)
}

// Carta sem tcgdex_id salvo, mas com imagem oficial: ".../sv/sv03.5/166/high.webp" → "sv03.5-166"
const TCGDEX_IMAGE = /^https:\/\/assets\.tcgdex\.net\/[a-z-]+\/[^/]+\/([A-Za-z0-9._-]+)\/([A-Za-z0-9]+)(?:\/|$)/
export const tcgdexRefOf = item => item.tcgdex_id || (item.image_url?.match(TCGDEX_IMAGE)?.slice(1, 3).join('-') ?? null)

// Pokémon de um espaço sem pokemon_id: observação no formato "Bulbasaur · 166/165"
const pokemonFromNotes = notes => (notes ? pokemonByName.get(normalize(String(notes).split('·')[0])) ?? null : null)

// Cartas da Pokédex + espaços ocupados de todos os fichários do usuário (inclusive Excesso), num formato só.
// item: { key, source: 'pokedex' | 'slot', label, where, image_url, collection, rarity, language,
//         tcgdex_id, tcgdex_ref (id salvo ou lido da imagem), manual_value_brl, quantity, pokemon_id,
//         pokemon_ref (id salvo ou lido da observação), created_at (só Pokédex) }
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

async function loadCollection(userId) {
  const [cards, fichRes] = await Promise.all([
    loadAllCards(userId),
    supabase.from('ficharios').select('id, name').eq('user_id', userId),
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
    const { data: folhas, error } = await supabase.from('folhas').select('id, fichario_id, slots').in('fichario_id', [...fichNames.keys()])
    if (error) throw error
    for (const folha of folhas) {
      (folha.slots ?? []).forEach((sl, i) => {
        // null = célula coberta por mescla; sem imagem nem dados = espaço vazio
        if (!sl || !(sl.image_url || sl.tcgdex_id || sl.collection || sl.manual_value_brl != null)) return
        const item = {
          key: `f:${folha.id}:${i}`, source: 'slot', label: pokemonById.get(sl.pokemon_id) ?? sl.collection ?? 'Carta',
          where: fichNames.get(folha.fichario_id), image_url: sl.image_url, collection: sl.collection,
          rarity: sl.rarity ?? null, language: sl.language ?? null, tcgdex_id: sl.tcgdex_id ?? null,
          manual_value_brl: sl.manual_value_brl ?? null, quantity: safeQuantity(sl.quantity),
          pokemon_id: sl.pokemon_id ?? null, pokemon_ref: sl.pokemon_id ?? pokemonFromNotes(sl.notes), created_at: null,
        }
        items.push({ ...item, tcgdex_ref: tcgdexRefOf(item) })
      })
    }
  }
  return items
}

// { status: 'loading' | 'ok' | 'error', items, message }
export function useCollection(userId) {
  const [state, setState] = useState({ status: 'loading', items: [] })
  useEffect(() => {
    if (!userId) { setState({ status: 'error', items: [], message: 'Entre na sua conta para ver a coleção.' }); return }
    let cancelled = false
    setState({ status: 'loading', items: [] })
    loadCollection(userId)
      .then(items => { if (!cancelled) setState({ status: 'ok', items }) })
      .catch(err => { if (!cancelled) setState({ status: 'error', items: [], message: err.message }) })
    return () => { cancelled = true }
  }, [userId])
  return state
}

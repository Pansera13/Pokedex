import pokemonData from '../data/pokemon.json'
import { supabase, PLACEHOLDER_URL } from './supabase'
import { POKEDEX_EXTRA } from './ficharios'
import { missingView, ownerPage } from './physicalCard'

async function readPages(fichario, viewerId) {
  const read = (table, columns) => supabase.from(table).select(columns)
    .eq('fichario_id', fichario.id).order('position', { ascending: true })
  if (viewerId && viewerId === fichario.user_id && fichario.name !== POKEDEX_EXTRA) {
    const result = await read('my_physical_pages', 'id, position, slots, slot_purchases')
    if (!result.error) return { data: result.data.map(ownerPage) }
    if (!missingView(result.error)) return result
  }
  return read('folhas', 'id, position, slots')
}

// As folhas numeradas existem apenas na visualização compartilhada.
// Só as extras têm registros em folhas.
export async function loadBinderPages(fichario, viewerId) {
  const isPokedex = fichario.name === POKEDEX_EXTRA
  const [extras, cards] = await Promise.all([
    readPages(fichario, viewerId),
    isPokedex ? supabase.rpc('shared_pokedex', { p_fichario_id: fichario.id }) : null,
  ])
  if (extras.error) throw extras.error
  if (!isPokedex) return extras.data
  if (cards.error) throw cards.error
  if (!cards.data) return null

  const size = (fichario.cols || 3) * (fichario.rows || 3)
  if (size < 1) throw new Error('Formato inválido da Pokédex.')
  const pages = []
  for (let i = 0; i < pokemonData.length; i += size) {
    const slots = pokemonData.slice(i, i + size).map(pokemon => ({
      name: pokemon.name,
      pokemon_id: pokemon.id, // usado pelos filtros (slotFilters.js)
      occupied: !!cards.data[pokemon.id],
      placeholder: !cards.data[pokemon.id], // imagem de reserva: não conta como carta nos filtros
      image_url: cards.data[pokemon.id] || PLACEHOLDER_URL(pokemon.id),
      colspan: 1,
      rowspan: 1,
    }))
    pages.push({ slots })
  }
  return pages.concat(extras.data)
}

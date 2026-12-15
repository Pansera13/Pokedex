import pokemonData from '../data/pokemon.json'
import { supabase, PLACEHOLDER_URL } from './supabase'
import { POKEDEX_EXTRA } from './ficharios'

// As folhas numeradas existem apenas na visualização compartilhada.
// Só as extras têm registros em folhas.
export async function loadBinderPages(fichario) {
  const isPokedex = fichario.name === POKEDEX_EXTRA
  const [extras, cards] = await Promise.all([
    supabase.from('folhas').select('id, position, slots')
      .eq('fichario_id', fichario.id).order('position', { ascending: true }),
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
      occupied: !!cards.data[pokemon.id],
      image_url: cards.data[pokemon.id] || PLACEHOLDER_URL(pokemon.id),
      colspan: 1,
      rowspan: 1,
    }))
    pages.push({ slots })
  }
  return pages.concat(extras.data)
}

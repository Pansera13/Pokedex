import pokemonData from '../data/pokemon.json' with { type: 'json' }
import { supabase, PLACEHOLDER_URL } from './supabase.ts'
import { POKEDEX_EXTRA, readPagesOf } from './ficharios.ts'
import type { OwnerPage } from './ficharios.ts'
import type { Slot } from '../types/binder.ts'

type BinderRef = { id: string; name: string; user_id: string; cols?: number | null; rows?: number | null }
// Folha da Pokédex compartilhada: montada na hora, sem registro em folhas (id/position só nas extras)
export type BinderPage = OwnerPage | { id?: undefined; position?: undefined; slots: Slot[] }

// As folhas numeradas existem apenas na visualização compartilhada.
// Só as extras têm registros em folhas.
export async function loadBinderPages(fichario: BinderRef, viewerId: string | null | undefined): Promise<BinderPage[] | null> {
  const isPokedex = fichario.name === POKEDEX_EXTRA
  const ownerView = !!viewerId && viewerId === fichario.user_id && !isPokedex
  const [extras, cards] = await Promise.all([
    readPagesOf(fichario.id, ownerView),
    isPokedex ? supabase.rpc('shared_pokedex', { p_fichario_id: fichario.id }) : null,
  ])
  if (!isPokedex || !cards) return extras
  if (cards.error) throw cards.error
  if (!cards.data) return null
  // { "25": "https://…/high.webp", … }: Pokémon que o dono tem → imagem da carta
  const owned = cards.data as Record<string, string | null>

  const size = (fichario.cols || 3) * (fichario.rows || 3)
  if (size < 1) throw new Error('Formato inválido da Pokédex.')
  const pages: BinderPage[] = []
  for (let i = 0; i < pokemonData.length; i += size) {
    const slots = pokemonData.slice(i, i + size).map(pokemon => ({
      name: pokemon.name,
      pokemon_id: pokemon.id, // usado pelos filtros (slotFilters.ts)
      occupied: !!owned[pokemon.id],
      placeholder: !owned[pokemon.id], // imagem de reserva: não conta como carta nos filtros
      image_url: owned[pokemon.id] || PLACEHOLDER_URL(pokemon.id),
      colspan: 1,
      rowspan: 1,
    }))
    pages.push({ slots })
  }
  return pages.concat(extras)
}

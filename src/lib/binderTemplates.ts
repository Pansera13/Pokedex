// O atributo de import é exigido pelo node --test (Node 24); o Vite aceita igual (como em pokemonNames.ts)
import pokemonData from '../data/pokemon.json' with { type: 'json' }
import type { Reservation, SlotList } from '../types/binder.ts'
import { emptySlot } from './batchPlacement.ts'

// Fichário a partir de um modelo (sem acesso ao banco; testado em tests/binderTemplates.test.ts).
// Espaço reservado = espaço vazio (occupied false, sem image_url) com `reserved`:
//   Pokédex: { pokemon_id, name, number }   Set: { tcgdex_id, name, number, total, image_url }
// Sem image_url ele não conta como carta (valor, estatísticas, trocas); a tela mostra a carta genérica apagada.

export type TemplateSet = {
  total?: number | null
  cards?: { id: string; name: string; localId?: string | number | null; image_url?: string | null }[]
}

export const REGION_ALL = 'Todas'
export const REGIONS: string[] = [...new Set(pokemonData.map(p => p.region))]

export function regionReservations(region: string): Reservation[] {
  return pokemonData
    .filter(p => region === REGION_ALL || p.region === region)
    .map(p => ({ pokemon_id: p.id, name: p.name, number: String(p.id).padStart(3, '0') }))
}

// Ordem do número da carta: 1, 2, 10… e depois os com letras (TG1, SV01…)
const byNumber = (a: string, b: string) => {
  const na = /^\d+$/.test(a)
  const nb = /^\d+$/.test(b)
  if (na !== nb) return na ? -1 : 1
  return a.localeCompare(b, undefined, { numeric: true })
}

export function setReservations(set: TemplateSet | null | undefined): Reservation[] {
  return [...(set?.cards ?? [])]
    .sort((a, b) => byNumber(String(a.localId ?? ''), String(b.localId ?? '')))
    .map(c => ({ tcgdex_id: c.id, name: c.name, number: String(c.localId ?? ''), total: set?.total ?? null, image_url: c.image_url ?? null }))
}

// Reservas → folhas cols × rows, em ordem; o resto da última folha fica livre
export function templatePages(reservations: Reservation[], cols: number, rows: number): SlotList[] {
  const size = cols * rows
  const pages: SlotList[] = []
  for (let i = 0; i < reservations.length; i += size) {
    pages.push(Array.from({ length: size }, (_, j) => {
      const reserved = reservations[i + j]
      return reserved ? { ...emptySlot(), reserved } : emptySlot()
    }))
  }
  return pages
}

// Rótulo de um espaço reservado: "Pikachu · 025" / "Weedle · 10/207"
export const reservedLabel = (r: Reservation): string => [r.name, r.total ? `${r.number}/${r.total}` : r.number].filter(Boolean).join(' · ')

// O atributo de import é exigido pelo node --test (Node 24); o Vite aceita igual (como em pokemonNames.js)
import pokemonData from '../data/pokemon.json' with { type: 'json' }

// Fichário a partir de um modelo (sem acesso ao banco; testado em tests/binderTemplates.test.js).
// Espaço reservado = espaço vazio (occupied false, sem image_url) com `reserved`:
//   Pokédex: { pokemon_id, name, number }   Set: { tcgdex_id, name, number, total, image_url }
// Sem image_url ele não conta como carta (valor, estatísticas, trocas); a tela mostra a carta genérica apagada.

export const REGION_ALL = 'Todas'
export const REGIONS = [...new Set(pokemonData.map(p => p.region))]

const emptySlot = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })

export function regionReservations(region) {
  return pokemonData
    .filter(p => region === REGION_ALL || p.region === region)
    .map(p => ({ pokemon_id: p.id, name: p.name, number: String(p.id).padStart(3, '0') }))
}

// Ordem do número da carta: 1, 2, 10… e depois os com letras (TG1, SV01…)
const byNumber = (a, b) => {
  const na = /^\d+$/.test(a)
  const nb = /^\d+$/.test(b)
  if (na !== nb) return na ? -1 : 1
  return a.localeCompare(b, undefined, { numeric: true })
}

export function setReservations(set) {
  return [...(set?.cards ?? [])]
    .sort((a, b) => byNumber(String(a.localId ?? ''), String(b.localId ?? '')))
    .map(c => ({ tcgdex_id: c.id, name: c.name, number: String(c.localId ?? ''), total: set.total ?? null, image_url: c.image_url ?? null }))
}

// Reservas → folhas cols × rows, em ordem; o resto da última folha fica livre
export function templatePages(reservations, cols, rows) {
  const size = cols * rows
  const pages = []
  for (let i = 0; i < reservations.length; i += size) {
    pages.push(Array.from({ length: size }, (_, j) => {
      const reserved = reservations[i + j]
      return reserved ? { ...emptySlot(), reserved } : emptySlot()
    }))
  }
  return pages
}

// Rótulo de um espaço reservado: "Pikachu · 025" / "Weedle · 10/207"
export const reservedLabel = r => [r.name, r.total ? `${r.number}/${r.total}` : r.number].filter(Boolean).join(' · ')

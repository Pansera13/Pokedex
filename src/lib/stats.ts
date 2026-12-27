import pokemonData from '../data/pokemon.json' with { type: 'json' }
import type { Option } from './cardLabels.ts'

// Item da coleção inteira (Pokédex, fichários, Excesso), montado em hooks/useCollection
export type CollectionItem = {
  source: string
  pokemon_id?: number | null
  pokemon_ref?: number | null
  quantity: number
  created_at?: string | null // ISO 8601; só a Pokédex tem
  [field: string]: unknown
}
export type RegionProgress = { region: string; owned: number; total: number; pct: number }
export type PokedexProgress = { owned: number; total: number; pct: number; regions: RegionProgress[] }

// Regiões na ordem da Pokédex nacional (Kanto, Johto, …, Paldea)
export const REGIONS: string[] = [...new Set(pokemonData.map(p => p.region))]
const regionTotals = REGIONS.map(region => ({ region, ids: pokemonData.filter(p => p.region === region).map(p => p.id) }))

const pct = (owned: number, total: number) => (total ? Math.round((owned / total) * 1000) / 10 : 0)

// Pokédex completa: Pokémon diferentes com carta em qualquer lugar da coleção (Pokédex, fichários, Excesso),
// no geral e por região. Espaço sem pokemon_id usa o Pokémon lido da observação (pokemon_ref).
export function pokedexProgress(items: CollectionItem[]): PokedexProgress {
  const owned = new Set(items.map(i => i.pokemon_ref ?? i.pokemon_id).filter(Boolean))
  return {
    owned: owned.size,
    total: pokemonData.length,
    pct: pct(owned.size, pokemonData.length),
    regions: regionTotals.map(({ region, ids }) => {
      const have = ids.filter(id => owned.has(id)).length
      return { region, owned: have, total: ids.length, pct: pct(have, ids.length) }
    }),
  }
}

export type CountRow = { value: string | null; label: string; count: number }

// Contagem por um campo (raridade, idioma), na ordem das opções; valores vazios viram "Não informado"
export function countBy(items: CollectionItem[], field: string, options: Option[]): CountRow[] {
  const counts = new Map<unknown, number>()
  for (const item of items) counts.set(item[field] || null, (counts.get(item[field] || null) ?? 0) + item.quantity)
  const known = options.map(o => ({ value: o.value, label: o.label, count: counts.get(o.value) ?? 0 }))
  const unknown = [...counts].filter(([v]) => !options.some(o => o.value === v)).reduce((s, [, c]) => s + c, 0)
  return unknown ? [...known, { value: null, label: 'Não informado', count: unknown }] : known
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short' })

export type MonthCount = { key: string; label: string; year: number; count: number }

// Cartas adicionadas por mês (só a Pokédex tem data de cadastro): últimos `months` meses + o melhor mês de todos
export function cardsPerMonth(items: CollectionItem[], months = 12, now = new Date()): { series: MonthCount[]; best: number } {
  const counts = new Map<string, number>()
  for (const item of items) {
    if (item.source !== 'pokedex' || !item.created_at) continue
    const key = monthKey(new Date(item.created_at))
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const series = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    const key = monthKey(d)
    return { key, label: monthLabel.format(d).replace('.', ''), year: d.getFullYear(), count: counts.get(key) ?? 0 }
  })
  const best = Math.max(0, ...counts.values())
  return { series, best }
}

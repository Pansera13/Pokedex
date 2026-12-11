import pokemonData from '../data/pokemon.json'

// Regiões na ordem da Pokédex nacional (Kanto, Johto, …, Paldea)
export const REGIONS = [...new Set(pokemonData.map(p => p.region))]
const regionTotals = REGIONS.map(region => ({ region, ids: pokemonData.filter(p => p.region === region).map(p => p.id) }))

const pct = (owned, total) => (total ? Math.round((owned / total) * 1000) / 10 : 0)

// Pokédex completa: Pokémon diferentes com carta em qualquer lugar da coleção (Pokédex, fichários, Excesso),
// no geral e por região. Espaço sem pokemon_id usa o Pokémon lido da observação (pokemon_ref).
export function pokedexProgress(items) {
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

// Contagem por um campo (raridade, idioma), na ordem das opções; valores vazios viram "Não informado"
export function countBy(items, field, options) {
  const counts = new Map()
  for (const item of items) counts.set(item[field] || null, (counts.get(item[field] || null) ?? 0) + item.quantity)
  const known = options.map(o => ({ value: o.value, label: o.label, count: counts.get(o.value) ?? 0 }))
  const unknown = [...counts].filter(([v]) => !options.some(o => o.value === v)).reduce((s, [, c]) => s + c, 0)
  return unknown ? [...known, { value: null, label: 'Não informado', count: unknown }] : known
}

const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short' })

// Cartas adicionadas por mês (só a Pokédex tem data de cadastro): últimos `months` meses + o melhor mês de todos
export function cardsPerMonth(items, months = 12, now = new Date()) {
  const counts = new Map()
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

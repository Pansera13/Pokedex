import pokemonData from '../data/pokemon.json' with { type: 'json' }

// Nome → Pokémon da Pokédex nacional, tolerante a acentos, espaços, pontuação e ♀/♂.
// "Nidoran♀" → "nidoranf" (igual a "Nidoran F" do pokemon.json)
export const normalizeName = (s: unknown): string => String(s ?? '').replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()

export const pokemonNameById = new Map<number, string>(pokemonData.map(p => [p.id, p.name]))

// Nome completo e, para formas ("Giratina Altered", "Lycanroc Midday"), também só a 1ª palavra
const idByName = new Map<string, number>()
for (const p of pokemonData) idByName.set(normalizeName(p.name), p.id)
for (const p of pokemonData) {
  const first = p.name.split(' ')[0]
  if (p.name.includes(' ') && first.length >= 5 && !idByName.has(normalizeName(first))) idByName.set(normalizeName(first), p.id)
}

// Pokémon pelo nome da carta ("Dragapult ex", "Bulbasaur · 166/165"): tenta o nome todo e depois sem o sufixo
export function pokemonIdFromName(name: string | null | undefined): number | null {
  if (!name) return null
  const words = String(name).split('·')[0].trim().split(/\s+/)
  for (let n = words.length; n >= 1; n--) {
    const id = idByName.get(normalizeName(words.slice(0, n).join(' ')))
    if (id) return id
  }
  return null
}

// Pokémon pelo nome de uma carta, com ou sem prefixo antes do nome ("Mega Rayquaza ex", "Cynthia's Garchomp ex", "Alolan Raichu")
export function pokemonIdFromCardName(name: string | null | undefined): number | null {
  const words = String(name ?? '').trim().split(/\s+/)
  for (let i = 0; i < words.length; i++) {
    const id = pokemonIdFromName(words.slice(i).join(' '))
    if (id) return id
  }
  return null
}

// Pokémon cujo nome contém o texto digitado (busca)
export function pokemonIdsMatching(text: string): number[] {
  const q = normalizeName(text)
  if (q.length < 2) return []
  return pokemonData.filter(p => normalizeName(p.name).includes(q)).map(p => p.id)
}

// PokéAPI (https://pokeapi.co): cadeia de evolução e dados da espécie para a página do Pokémon.
// Grátis, sem chave e com CORS. Uma consulta por Pokémon durante a sessão (falha não fica guardada).

const API = 'https://pokeapi.co/api/v2'
const SPECIES_ID = /\/pokemon-species\/(\d+)\/?$/
const MAX_ID = 1025

// Árvore de evolução → estágios em ordem; ramos (Eevee) ficam juntos no mesmo estágio. [[{ id, name }], ...]
export function evolutionStages(chain) {
  const stages = []
  const walk = (node, depth) => {
    const id = Number(node?.species?.url?.match(SPECIES_ID)?.[1])
    if (!Number.isInteger(id)) return
    ;(stages[depth] ??= []).push({ id, name: node.species.name })
    for (const next of node.evolves_to ?? []) walk(next, depth + 1)
  }
  walk(chain, 0)
  return stages
}

// Altura em metros e peso em quilos (a API usa decímetros e hectogramas)
export function speciesFacts(pokemon, species) {
  return {
    heightM: Number.isFinite(pokemon?.height) ? pokemon.height / 10 : null,
    weightKg: Number.isFinite(pokemon?.weight) ? pokemon.weight / 10 : null,
    legendary: species?.is_legendary === true,
    mythical: species?.is_mythical === true,
  }
}

const TIMEOUT_MS = 10000 // PokéAPI travada não deixa "Carregando" para sempre

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`PokéAPI respondeu ${res.status}`)
  return res.json()
}

const extras = new Map()
// → { stages, facts } do Pokémon (número da Pokédex nacional)
export function getPokemonExtras(id) {
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) return Promise.resolve(null)
  if (!extras.has(id)) {
    const load = (async () => {
      const [species, pokemon] = await Promise.all([getJson(`${API}/pokemon-species/${id}`), getJson(`${API}/pokemon/${id}`)])
      const chainUrl = species?.evolution_chain?.url
      const chain = typeof chainUrl === 'string' && chainUrl.startsWith(`${API}/evolution-chain/`) ? (await getJson(chainUrl)).chain : null
      return { stages: evolutionStages(chain), facts: speciesFacts(pokemon, species) }
    })()
    extras.set(id, load.catch(err => { extras.delete(id); throw err }))
  }
  return extras.get(id)
}

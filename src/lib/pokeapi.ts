// PokéAPI (https://pokeapi.co): cadeia de evolução e dados da espécie para a página do Pokémon.
// Grátis, sem chave e com CORS. Uma consulta por Pokémon durante a sessão (falha não fica guardada).

// Só os campos usados das respostas da PokéAPI (o resto é ignorado)
type ChainNode = { species?: { name: string; url?: string }; evolves_to?: ChainNode[] }
type PokemonResponse = { height?: number; weight?: number }
type SpeciesResponse = { is_legendary?: boolean; is_mythical?: boolean; evolution_chain?: { url?: string } }

export type EvolutionStage = { id: number; name: string }[]
export type SpeciesFacts = { heightM: number | null; weightKg: number | null; legendary: boolean; mythical: boolean }
export type PokemonExtras = { stages: EvolutionStage[]; facts: SpeciesFacts }

const API = 'https://pokeapi.co/api/v2'
const SPECIES_ID = /\/pokemon-species\/(\d+)\/?$/
const MAX_ID = 1025

// Árvore de evolução → estágios em ordem; ramos (Eevee) ficam juntos no mesmo estágio. [[{ id, name }], ...]
export function evolutionStages(chain: ChainNode | null | undefined): EvolutionStage[] {
  const stages: EvolutionStage[] = []
  const walk = (node: ChainNode | null | undefined, depth: number) => {
    const id = Number(node?.species?.url?.match(SPECIES_ID)?.[1])
    if (!node?.species || !Number.isInteger(id)) return
    ;(stages[depth] ??= []).push({ id, name: node.species.name })
    for (const next of node.evolves_to ?? []) walk(next, depth + 1)
  }
  walk(chain, 0)
  return stages
}

// Altura em metros e peso em quilos (a API usa decímetros e hectogramas)
export function speciesFacts(pokemon: PokemonResponse | null | undefined, species: SpeciesResponse | null | undefined): SpeciesFacts {
  return {
    heightM: Number.isFinite(pokemon?.height) ? (pokemon?.height as number) / 10 : null,
    weightKg: Number.isFinite(pokemon?.weight) ? (pokemon?.weight as number) / 10 : null,
    legendary: species?.is_legendary === true,
    mythical: species?.is_mythical === true,
  }
}

const TIMEOUT_MS = 10000 // PokéAPI travada não deixa "Carregando" para sempre

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`PokéAPI respondeu ${res.status}`)
  return res.json() as Promise<T>
}

const extras = new Map<number, Promise<PokemonExtras>>()
// → { stages, facts } do Pokémon (número da Pokédex nacional)
export function getPokemonExtras(id: number): Promise<PokemonExtras | null> {
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) return Promise.resolve(null)
  let cached = extras.get(id)
  if (!cached) {
    const load = (async () => {
      const [species, pokemon] = await Promise.all([
        getJson<SpeciesResponse>(`${API}/pokemon-species/${id}`),
        getJson<PokemonResponse>(`${API}/pokemon/${id}`),
      ])
      const chainUrl = species?.evolution_chain?.url
      const chain = typeof chainUrl === 'string' && chainUrl.startsWith(`${API}/evolution-chain/`)
        ? (await getJson<{ chain: ChainNode }>(chainUrl)).chain
        : null
      return { stages: evolutionStages(chain), facts: speciesFacts(pokemon, species) }
    })()
    cached = load.catch(err => { extras.delete(id); throw err })
    extras.set(id, cached)
  }
  return cached
}

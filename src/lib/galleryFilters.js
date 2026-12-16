import { normalizeName } from './pokemonNames.js'

export const TYPE_LABELS = {
  steel: 'Aço', water: 'Água', dragon: 'Dragão', electric: 'Elétrico', fairy: 'Fada',
  ghost: 'Fantasma', fire: 'Fogo', ice: 'Gelo', bug: 'Inseto', fighting: 'Lutador',
  normal: 'Normal', rock: 'Pedra', grass: 'Planta', psychic: 'Psíquico', dark: 'Sombrio',
  ground: 'Terra', poison: 'Venenoso', flying: 'Voador',
}

export function filterGallery(pokemon, cards, params) {
  const min = Number(params.get('min')) || 1
  const max = Number(params.get('max')) || pokemon.length
  const region = params.get('region')
  const type = params.get('type')
  const generation = Number(params.get('generation'))
  const name = normalizeName(params.get('name'))
  const status = params.get('status')
  const collection = params.get('collection')
  const language = params.get('language')
  const rarity = params.get('rarity')
  const needsCard = !!(collection || language || rarity)

  // Uma única edição deve satisfazer todos os critérios. Prefere o destaque entre as compatíveis.
  const cardMap = {}
  for (const card of cards) {
    if (collection && card.collection !== collection) continue
    if (language && card.language !== language) continue
    if (rarity && card.rarity !== rarity) continue
    if (card.is_featured || !cardMap[card.pokemon_id]) {
      cardMap[card.pokemon_id] = {
        imageUrl: card.is_featured || needsCard ? card.image_url : null,
        grading_company: card.is_featured || needsCard ? card.grading_company : null,
        grade: card.grade,
      }
    }
  }

  const filtered = pokemon.filter(p => {
    if (p.id < min || p.id > max) return false
    if (region && p.region !== region) return false
    if (generation && p.generation !== generation) return false
    if (type && !p.types.includes(type)) return false
    if (name && !normalizeName(p.name).includes(name)) return false
    if ((needsCard || status === 'registered') && !cardMap[p.id]) return false
    if (status === 'unregistered' && cardMap[p.id]) return false
    return true
  })
  const hasActiveFilters = !!(min !== 1 || max !== pokemon.length || region || type || generation ||
    params.get('name') || needsCard || (status && status !== 'all'))
  return { filtered, cardMap, hasActiveFilters }
}

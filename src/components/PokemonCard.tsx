import { useNavigate } from 'react-router-dom'
import { PLACEHOLDER_URL } from '../lib/supabase'
import { cardThumb } from '../lib/images'
import { GradeBadge } from './PhysicalCard'
import type { GalleryEntry, Pokemon } from '../lib/galleryFilters.ts'

// displayWidth: largura exibida (px), para escolher a versão leve da imagem
// priority: cartas do topo da página pedem a imagem antes das demais
export default function PokemonCard({ pokemon, card, displayWidth, priority = false }: {
  pokemon: Pick<Pokemon, 'id' | 'name'>; card?: GalleryEntry | null; displayWidth?: number; priority?: boolean
}) {
  const navigate = useNavigate()

  const src = cardThumb(card?.imageUrl, displayWidth) || PLACEHOLDER_URL(pokemon.id)

  return (
    <div
      onClick={() => navigate(`/pokemon/${pokemon.id}`)}
      className="relative cursor-pointer rounded-xl overflow-hidden bg-white dark:bg-[#161A2E] shadow-sm hover:shadow-md transition-all border border-gray-100 w-full h-full dark:border-white/10"
    >
      <GradeBadge card={card} />
      {card && (
        <span className="absolute top-1.5 right-1.5 bg-green-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full z-10 leading-none">
          ✓
        </span>
      )}
      {/* Sem loading="lazy": as cartas da página já estão na tela, e o lazy só atrasava o pedido.
          key por Pokémon evita mostrar por um instante a imagem da carta anterior ao virar a página. */}
      {/* Pokémon que ainda falta: carta genérica apagada, como os espaços reservados dos fichários de modelo */}
      <img
        key={pokemon.id}
        src={src}
        alt={pokemon.name}
        className={`w-full h-full object-contain object-center ${card ? '' : 'opacity-35 grayscale'}`}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={e => { e.currentTarget.src = PLACEHOLDER_URL(pokemon.id) }}
      />
      {!card && (
        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] leading-tight px-1 py-0.5 truncate">
          {pokemon.name} · {String(pokemon.id).padStart(3, '0')}
        </span>
      )}
    </div>
  )
}

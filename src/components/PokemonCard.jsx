import { useNavigate } from 'react-router-dom'
import { PLACEHOLDER_URL } from '../lib/supabase'
import { cardThumb } from '../lib/images'
import { GradeBadge } from './PhysicalCard'

// displayWidth: largura exibida (px), para escolher a versão leve da imagem
// priority: cartas do topo da página pedem a imagem antes das demais
export default function PokemonCard({ pokemon, card, displayWidth, priority = false }) {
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
      <img
        key={pokemon.id}
        src={src}
        alt={pokemon.name}
        className="w-full h-full object-contain object-center"
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={e => { e.target.src = PLACEHOLDER_URL(pokemon.id) }}
      />
    </div>
  )
}

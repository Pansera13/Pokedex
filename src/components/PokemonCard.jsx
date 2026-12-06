import { useNavigate } from 'react-router-dom'
import { PLACEHOLDER_URL } from '../lib/supabase'

export default function PokemonCard({ pokemon, imageUrl, hasCard }) {
  const navigate = useNavigate()

  const src = imageUrl || PLACEHOLDER_URL(pokemon.id)

  return (
    <div
      onClick={() => navigate(`/pokemon/${pokemon.id}`)}
      className="relative cursor-pointer rounded-xl overflow-hidden bg-white dark:bg-[#161A2E] shadow-sm hover:shadow-md transition-all border border-gray-100 w-full h-full dark:border-white/10"
    >
      {hasCard && (
        <span className="absolute top-1.5 right-1.5 bg-green-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full z-10 leading-none">
          ✓
        </span>
      )}
      <img
        src={src}
        alt={pokemon.name}
        className="w-full h-full object-contain object-center"
        loading="lazy"
        onError={e => { e.target.src = PLACEHOLDER_URL(pokemon.id) }}
      />
    </div>
  )
}

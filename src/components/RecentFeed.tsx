import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { recentCards } from '../lib/social'
import type { RecentCard } from '../lib/social.ts'
import { cardThumb } from '../lib/images'
import pokemonData from '../data/pokemon.json'

const pokemonName = new Map(pokemonData.map(p => [p.id, p.name]))

function timeAgo(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ontem' : `há ${d} dias`
}

// Feed do Explorar: cartas que outras pessoas (com perfil público) cadastraram na Pokédex por último
export default function RecentFeed() {
  const { session } = useAuth()
  const userId = session?.user?.id ?? null
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; cards: RecentCard[]; message?: string }>({ status: 'loading', cards: [] })

  useEffect(() => {
    let cancelled = false
    recentCards(userId).then(result => {
      if (!cancelled) setState(result.error ? { status: 'error', cards: [], message: result.error } : { status: 'ok', cards: result.cards ?? [] })
    })
    return () => { cancelled = true }
  }, [userId])

  return (
    <section aria-labelledby="feed-recentes" className="flex flex-col gap-3">
      <h2 id="feed-recentes" className="text-sm font-bold text-gray-700 dark:text-gray-300">Adicionadas recentemente</h2>
      {state.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando…</p>}
      {state.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar o feed. {state.message}</p>}
      {state.status === 'ok' && !state.cards.length && (
        <p className="text-sm text-gray-500 dark:text-gray-400">Nada por aqui ainda. Aparecem as cartas de quem deixou o perfil público.</p>
      )}
      {state.cards.length > 0 && (
        <ul className="grid gap-3 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
          {state.cards.map(c => (
            <li key={c.id} className="min-w-0 flex flex-col gap-1">
              <Link to={`/u/${c.user_id}`} className="block rounded-lg overflow-hidden bg-white shadow-sm aspect-[63/88] hover:ring-2 hover:ring-violet-400 dark:bg-[#161A2E]"
                aria-label={`${pokemonName.get(c.pokemon_id) ?? 'Carta'} de ${c.owner ?? 'um usuário'}`}>
                <img src={cardThumb(c.image_url, 140) ?? undefined} alt="" loading="lazy" className="w-full h-full object-contain" />
              </Link>
              <p className="text-xs font-semibold text-gray-800 truncate dark:text-gray-200">{pokemonName.get(c.pokemon_id) ?? 'Carta'}</p>
              <p className="text-[11px] text-gray-500 truncate -mt-1 dark:text-gray-400">{c.owner ?? 'Usuário'} · {timeAgo(c.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

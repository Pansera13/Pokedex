import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { getLikes, setLiked } from '../lib/social'
import type { SocialTarget } from '../lib/social.ts'

type LikeResult = Awaited<ReturnType<typeof getLikes>>

// Botão de curtir + contador para fichário ou deck. Só dá para curtir quando é público e com login.
// target: { type: 'fichario' | 'deck', id }
export default function LikeButton({ target, isPublic }: { target: SocialTarget; isPublic: boolean }) {
  const { session } = useAuth()
  const userId = session?.user?.id ?? null
  const [result, setState] = useState<LikeResult | null>(null) // { count, liked } | { unavailable } | null (carregando)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getLikes(target, userId).then(result => { if (!cancelled) setState(result) })
    return () => { cancelled = true }
  }, [target.type, target.id, userId])

  if (!result || 'unavailable' in result || 'error' in result) return null
  const state = result
  // Privado e sem curtidas: nada a mostrar
  if (!isPublic && !state.count) return null

  const canLike = isPublic && !!userId
  async function toggle() {
    if (!userId) { setError('Entre na sua conta para curtir.'); return }
    if (!canLike || busy) return
    const next = !state.liked
    const previous = state
    setBusy(true)
    setError('')
    setState({ count: state.count + (next ? 1 : -1), liked: next }) // otimista
    const err = await setLiked(target, next)
    setBusy(false)
    if (err) { setState(previous); setError(err) }
  }

  const label = state.liked ? 'Descurtir' : 'Curtir'
  const title = !userId ? 'Entre na sua conta para curtir' : !isPublic ? 'Só dá para curtir quando está público' : label
  return (
    <span className="shrink-0 inline-flex items-center gap-1">
      <button type="button" onClick={toggle} disabled={busy || (!!userId && !isPublic)} aria-disabled={!canLike} aria-pressed={state.liked} title={title}
        aria-label={`${label} (${state.count} ${state.count === 1 ? 'curtida' : 'curtidas'})`}
        className={`text-xs px-3 py-1 rounded-lg border transition-colors disabled:cursor-default ${state.liked
          ? 'border-pink-300 bg-pink-50 text-pink-600 dark:border-pink-400/40 dark:bg-pink-500/15 dark:text-pink-300'
          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10 dark:disabled:hover:bg-white/5'}`}>
        {state.liked ? '♥' : '♡'} {state.count}
      </button>
      {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
    </span>
  )
}

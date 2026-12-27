import { copyPublicLink } from '../lib/publicLink'
import type { PublicProfile } from '../lib/profile.ts'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { getProfileSettings, loadPublicProfile } from '../lib/profile'
import CollectionValue from '../components/CollectionValue'
import CollectionStats from '../components/CollectionStats'
import Achievements from '../components/Achievements'
import Deckbox from '../components/Deckbox'

const LINK_BTN = 'text-sm px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-200'

// Perfil público (/u/:userId): abre sem login quando o dono deixou o perfil público.
// Visitante vê a Pokédex do dono e só os fichários/decks que já são públicos.
export default function PublicProfilePage() {
  const { userId } = useParams()
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const viewerId = session?.user?.id ?? null
  const isOwner = !!viewerId && viewerId === userId

  const [status, setStatus] = useState('loading') // loading | ready | private | error
  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [isPublic, setIsPublic] = useState(false)
  const [copied, setCopied] = useState(false)
  const collection = useCollection(status === 'ready' ? userId : null)

  useEffect(() => {
    if (authLoading || !userId) return
    let cancelled = false
    setStatus('loading')
    ;(async () => {
      const { settings, error } = await getProfileSettings(userId, isOwner)
      if (cancelled) return
      if (error) { setStatus('error'); return }
      if (!isOwner && !settings?.is_public) { setStatus('private'); return }
      const res = await loadPublicProfile(userId)
      if (cancelled) return
      if (res.error) { setStatus('error'); return }
      setIsPublic(!!settings?.is_public)
      setProfile(res.profile ?? null)
      setStatus('ready')
    })().catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [userId, isOwner, authLoading])

  async function copyLink() {
    if (!userId || !await copyPublicLink('u', userId)) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (status === 'loading') return <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol dark:text-gray-500">Carregando…</div>
  if (status !== 'ready' || !profile) return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">
        {status === 'private' ? 'Este perfil é privado ou não existe.' : 'Não foi possível carregar o perfil. Verifique sua conexão.'}
      </p>
      <button onClick={() => navigate(viewerId ? '/' : '/login')} className="text-violet-600 font-semibold dark:text-violet-400">{viewerId ? '← Início' : 'Entrar'}</button>
    </div>
  )

  const name = profile.name ?? 'Colecionador'

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        <header className="flex flex-col sm:flex-row items-center sm:items-end gap-4 text-center sm:text-left">
          <div className="w-24 h-24 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-blue-500 text-white text-3xl font-bold shadow-md dark:bg-blue-600">
            {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" className="w-full h-full object-cover" /> : name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 truncate dark:text-gray-100">{name}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Coleção Pokémon TCG</p>
          </div>
          {isOwner && (
            <div className="flex flex-col items-center sm:items-end gap-1">
              {isPublic
                ? <button type="button" onClick={copyLink} className={LINK_BTN}>{copied ? '✓ Link copiado' : '🔗 Copiar link'}</button>
                : <p className="text-xs text-amber-700 dark:text-amber-300">🔒 Só você vê esta página. Torne o perfil público em Meu Perfil.</p>}
              <Link to="/perfil" className="text-xs text-violet-600 hover:underline dark:text-violet-400">Editar perfil</Link>
            </div>
          )}
        </header>

        <CollectionValue collection={collection} />
        <CollectionStats collection={collection} />
        <Achievements collection={collection} />

        {profile.decks.length > 0 && (
          <section aria-labelledby="perfil-decks" className="flex flex-col gap-3">
            <h2 id="perfil-decks" className="text-sm font-medium text-gray-700 dark:text-gray-300">Decks ({profile.decks.length})</h2>
            <div className="flex flex-wrap gap-x-6 gap-y-4 justify-center sm:justify-start">
              {profile.decks.map(d => (
                <Deckbox key={d.id} deck={d} cards={d.deck_cards ?? []} onOpen={() => navigate(`/decks/${d.id}`)} />
              ))}
            </div>
          </section>
        )}

        {(profile.ficharios.length > 0 || profile.wishlistPublic) && (
          <section aria-labelledby="perfil-ficharios" className="flex flex-col gap-3">
            <h2 id="perfil-ficharios" className="text-sm font-medium text-gray-700 dark:text-gray-300">Fichários e listas</h2>
            <ul className="flex flex-wrap gap-2">
              {profile.ficharios.map(f => (
                <li key={f.id}><Link to={`/ficharios/${f.id}`} className={`${LINK_BTN} inline-block`}>📒 {f.name}</Link></li>
              ))}
              {profile.wishlistPublic && (
                <li><Link to={`/desejos/${userId}`} className={`${LINK_BTN} inline-block`}>⭐ Lista de desejos</Link></li>
              )}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

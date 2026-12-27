import { copyPublicLink } from '../lib/publicLink'
import type { DeckSummary } from '../lib/decks.ts'
import { useEffect, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useSession } from '../contexts/AuthContext'
import ConfirmDialog from '../components/ConfirmDialog'
import { deleteFichario, EXCESSO, POKEDEX_EXTRA } from '../lib/ficharios'
import { likeCounts } from '../lib/social'
import Deckbox from '../components/Deckbox'
import PublicPeople from '../components/PublicPeople'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame } from '../lib/collectionEvents'

// Fichários internos começam com "__" (ex.: __pokedex_extra__). No LIKE o "_" é coringa
// de um caractere, então precisa de escape: sem ele, '__%' escondia todo nome com 2+ letras.
const INTERNAL_NAME_PATTERN = '\\_\\_%'
const PUBLIC_DECKS_MAX = 50
// Texto digitado na busca é literal: "%" e "_" não podem virar coringas
type MyBinder = { id: string; name: string; is_public: boolean; cols: number; rows: number; created_at: string }
type ExploreBinder = { id: string; name: string; cols: number; rows: number; created_at: string; profiles: { display_name: string } | null }
type PublicDecks = { status: 'idle' | 'loading' | 'ok' | 'error'; list: (DeckSummary & { user_id: string })[]; likes: Map<string, number>; message?: string }

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&')

function useCopyLink() {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copy = useCallback(async (id: string) => {
    if (!await copyPublicLink('ficharios', id)) return
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }, [])
  return { copiedId, copy }
}

export default function FichariosPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mode = searchParams.get('mode') || 'pc'
  const galleryRoute = mode === 'mobile' ? '/mobile' : '/pc'
  const session = useSession()

  const [tab, setTab] = useState('meus')
  const [ficharios, setFicharios] = useState<MyBinder[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null) // fichário aguardando confirmação
  const [deleteError, setDeleteError] = useState('')
  const [listError, setListError] = useState('')
  const { copiedId, copy } = useCopyLink()

  // Explorar state
  const [nameFilter, setNameFilter] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [exploring, setExploring] = useState<ExploreBinder[]>([])
  const [exploringLoading, setExploringLoading] = useState(false)
  const [fichLikes, setFichLikes] = useState(new Map<string, number>()) // id → curtidas
  const [publicDecks, setPublicDecks] = useState<PublicDecks>({ status: 'idle', list: [], likes: new Map() })

  // silent: releitura automática (sem aviso de erro a cada 15 s)
  async function loadMine({ silent = false, isStale = (): boolean => false } = {}) {
    const { data, error } = await supabase
      .from('ficharios')
      .select('id, name, is_public, cols, rows, created_at')
      .eq('user_id', session.user.id)
      .not('name', 'like', INTERNAL_NAME_PATTERN)
      .order('created_at', { ascending: false })
    if (isStale()) return
    if (error) { if (!silent) setListError(`Não foi possível carregar seus fichários. ${error.message}`) }
    else setFicharios(prev => keepIfSame(prev, data || []))
  }

  useEffect(() => {
    loadMine().finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recarrega só ao trocar de usuário
  }, [session.user.id])
  // Relê a cada 15 s; parado durante uma exclusão
  useAutoRefresh(({ isStale }) => loadMine({ silent: true, isStale }), { key: session.user.id, paused: !!pendingDelete || !!deletingId })

  useEffect(() => {
    if (tab !== 'explorar') return
    let cancelled = false // evita que uma busca antiga sobrescreva a mais nova
    const timer = setTimeout(async () => {
      setExploringLoading(true)
      setListError('')
      try {
        // Tudo que é público aparece, inclusive a Pokédex e o Excesso. O perfil do dono entra por left join:
        // sem perfil o fichário aparece como "Usuário" (o !inner só quando há filtro pelo nome do usuário)
        const owner = userFilter.trim() ? 'profiles!inner(display_name)' : 'profiles(display_name)'
        let q = supabase
          .from('ficharios')
          .select(`id, name, cols, rows, created_at, ${owner}`)
          .eq('is_public', true)
          .order('created_at', { ascending: false })
          .limit(50)
        if (nameFilter.trim()) q = q.ilike('name', `%${escapeLike(nameFilter.trim())}%`)
        if (userFilter.trim()) q = q.ilike('profiles.display_name', `%${escapeLike(userFilter.trim())}%`)
        const { data, error } = await q
        if (cancelled) return
        if (error) { setListError(`Não foi possível buscar fichários públicos. ${error.message}`); return }
        // O select monta o join do perfil em texto (left/inner): o tipo vem daqui
        const binders = (data || []) as unknown as ExploreBinder[]
        setExploring(binders)
        const counts = await likeCounts('fichario', binders.map(f => f.id))
        if (!cancelled) setFichLikes(counts)
      } finally {
        if (!cancelled) setExploringLoading(false)
      }
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [tab, nameFilter, userFilter])

  // Decks públicos de todo mundo (Explorar), com as curtidas de cada um
  useEffect(() => {
    if (tab !== 'explorar') return
    let cancelled = false
    setPublicDecks(prev => ({ ...prev, status: 'loading' }))
    Promise.resolve(supabase.from('decks')
      .select('id, user_id, name, is_public, cover_card_id, cover_image_url, created_at, deck_cards(id, name, image_url, category, energy_type, rarity, hp, quantity, created_at)')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(PUBLIC_DECKS_MAX)
      .then(async ({ data, error }) => {
        if (cancelled) return
        if (error) throw error
        const likes = await likeCounts('deck', data.map(d => d.id))
        if (!cancelled) setPublicDecks({ status: 'ok', list: data, likes })
      }))
      .catch((err: Error) => { if (!cancelled) setPublicDecks({ status: 'error', list: [], likes: new Map(), message: err.message }) })
    return () => { cancelled = true }
  }, [tab])

  function askDelete(fichario: { id: string; name: string }) {
    setDeleteError('')
    setPendingDelete(fichario)
  }

  async function handleDelete() {
    if (!pendingDelete) return
    const { id } = pendingDelete
    setDeletingId(id)
    setDeleteError('')
    const err = await deleteFichario(id)
    setDeletingId(null)
    if (err) { setDeleteError(`Não foi possível excluir. ${err}`); return }
    setFicharios(prev => prev.filter(f => f.id !== id))
    setPendingDelete(null)
  }


  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate('/')} className="text-gray-400 hover:text-gray-600 transition-colors dark:text-gray-500 dark:hover:text-gray-300">
            ← Início
          </button>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Fichários</h1>
        </div>
      </header>

      <div className="flex-1 p-4 max-w-lg mx-auto w-full">
        {/* Pokédex — always visible default fichario */}
        <div className="mb-6">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 dark:text-gray-500">Padrão</p>
          <button
            onClick={() => navigate(galleryRoute)}
            className="w-full flex items-center gap-4 p-4 bg-blue-50 border-2 border-blue-200 rounded-2xl hover:bg-blue-100 active:scale-95 transition-all dark:bg-blue-500/15 dark:border-blue-400/40 dark:hover:bg-blue-500/25"
          >
            <span className="text-3xl">{mode === 'mobile' ? '📱' : '🖥️'}</span>
            <div className="text-left">
              <p className="font-bold text-blue-900 text-lg dark:text-blue-200">Pokédex</p>
              <p className="text-xs text-blue-500 dark:text-blue-300">Fichário padrão · sempre visível</p>
            </div>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 bg-gray-100 rounded-xl p-1 dark:bg-white/5">
          <button
            onClick={() => setTab('meus')}
            className={`flex-1 py-1.5 text-sm font-semibold rounded-lg transition-colors ${tab === 'meus' ? 'bg-white shadow text-gray-900 dark:bg-white/10 dark:text-gray-100' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}`}
          >
            Meus Fichários
          </button>
          <button
            onClick={() => setTab('explorar')}
            className={`flex-1 py-1.5 text-sm font-semibold rounded-lg transition-colors ${tab === 'explorar' ? 'bg-white shadow text-gray-900 dark:bg-white/10 dark:text-gray-100' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}`}
          >
            Explorar
          </button>
        </div>

        {listError && <p role="alert" className="mb-3 text-sm text-red-500 dark:text-red-400">{listError}</p>}

        {/* Meus Fichários */}
        {tab === 'meus' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider dark:text-gray-500">Meus Fichários</p>
              <button
                onClick={() => navigate(`/ficharios/new?mode=${mode}`)}
                className="text-sm font-semibold text-violet-600 hover:text-violet-800 transition-colors dark:text-violet-400 dark:hover:text-violet-300"
              >
                + Novo
              </button>
            </div>

            {loading ? (
              <p className="text-sm text-gray-400 py-8 text-center dark:text-gray-500">Carregando...</p>
            ) : ficharios.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-400 text-sm mb-4 dark:text-gray-500">Nenhum fichário criado ainda.</p>
                <button
                  onClick={() => navigate(`/ficharios/new?mode=${mode}`)}
                  className="px-6 py-3 bg-violet-600 text-white font-semibold rounded-xl hover:bg-violet-700 active:scale-95 transition-all shadow dark:bg-violet-500 dark:hover:bg-violet-600"
                >
                  Criar primeiro fichário
                </button>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {ficharios.map(f => (
                  <li key={f.id} className="flex items-center gap-3 superficie-vidro rounded-2xl shadow-sm border border-white/90 px-4 py-3 backdrop-blur-md dark:border-white/10">
                    <button
                      onClick={() => navigate(`/ficharios/${f.id}?mode=${mode}`)}
                      className="flex-1 text-left"
                    >
                      <p className="font-semibold text-gray-800 dark:text-gray-200">{f.name}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500">{f.is_public ? '🌐 Público' : '🔒 Privado'} · {f.cols}×{f.rows}</p>
                    </button>
                    {f.is_public && (
                      <button
                        onClick={() => copy(f.id)}
                        className="text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-400"
                      >
                        {copiedId === f.id ? '✓' : '🔗'}
                      </button>
                    )}
                    <button
                      onClick={() => askDelete(f)}
                      disabled={deletingId === f.id}
                      className="text-xs text-red-400 hover:text-red-600 transition-colors disabled:opacity-40 dark:hover:text-red-400"
                    >
                      Excluir
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {/* Explorar */}
        {tab === 'explorar' && (
          <div className="flex flex-col gap-3">
            {/* Explorar mostra só o que o usuário marcou como público: perfis, fichários (inclusive Pokédex) e decks */}
            <PublicPeople />
            <h2 className="text-sm font-bold text-gray-700 mt-4 dark:text-gray-300">Fichários públicos</h2>
            <div className="flex flex-col gap-2">
              <input
                type="text"
                placeholder="Nome do fichário…"
                value={nameFilter}
                onChange={e => setNameFilter(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
              />
              <input
                type="text"
                placeholder="Nome do usuário…"
                value={userFilter}
                onChange={e => setUserFilter(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
              />
            </div>

            {exploringLoading ? (
              <p className="text-sm text-gray-400 py-8 text-center dark:text-gray-500">Carregando...</p>
            ) : exploring.length === 0 ? (
              <p className="text-sm text-gray-400 py-8 text-center dark:text-gray-500">Nenhum fichário público encontrado.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {exploring.map(f => (
                  <li key={f.id} className="flex items-center gap-3 superficie-vidro rounded-2xl shadow-sm border border-white/90 px-4 py-3 backdrop-blur-md dark:border-white/10">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-800 dark:text-gray-200 truncate">
                        {f.name === EXCESSO ? '🔁 Excesso de cartas' : f.name === POKEDEX_EXTRA ? '📕 Pokédex' : f.name}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-gray-500">
                        por {f.profiles?.display_name ?? 'Usuário'} · {f.cols}×{f.rows}
                        {(fichLikes.get(f.id) ?? 0) > 0 && <span className="text-pink-500 dark:text-pink-300"> · ♥ {fichLikes.get(f.id)}</span>}
                      </p>
                    </div>
                    <button
                      onClick={() => navigate(`/ficharios/${f.id}?mode=${mode}`)}
                      className="shrink-0 text-xs px-3 py-1.5 bg-violet-600 text-white font-semibold rounded-lg hover:bg-violet-700 transition-colors dark:bg-violet-500 dark:hover:bg-violet-600"
                    >
                      Abrir
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h2 className="text-sm font-bold text-gray-700 mt-4 dark:text-gray-300">Decks públicos</h2>
            {publicDecks.status === 'loading' && <p role="status" className="text-sm text-gray-400 dark:text-gray-500">Carregando...</p>}
            {publicDecks.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar os decks. {publicDecks.message}</p>}
            {publicDecks.status === 'ok' && !publicDecks.list.length && <p className="text-sm text-gray-400 dark:text-gray-500">Nenhum deck público ainda.</p>}
            {publicDecks.list.length > 0 && (
              <ul className="flex flex-wrap gap-4 justify-center sm:justify-start">
                {publicDecks.list.map(d => (
                  <li key={d.id} className="flex flex-col items-center">
                    <Deckbox deck={d} cards={d.deck_cards ?? []} onOpen={() => navigate(`/decks/${d.id}`)} />
                    {(publicDecks.likes.get(d.id) ?? 0) > 0 && <span className="text-xs text-pink-500 -mt-1 dark:text-pink-300">♥ {publicDecks.likes.get(d.id)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        danger
        title="Excluir este fichário?"
        message={pendingDelete && `"${pendingDelete.name}" e todas as suas folhas, com as imagens enviadas, serão apagados. Isso não pode ser desfeito.`}
        confirmLabel="Excluir fichário"
        busy={!!deletingId}
        busyLabel="Excluindo…"
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

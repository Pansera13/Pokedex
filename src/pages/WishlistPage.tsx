import { copyPublicLink } from '../lib/publicLink'
import type { WishlistItem } from '../lib/wishlist.ts'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useFicharioVisibility } from '../hooks/useFicharioVisibility'
import { useRegisterCardSearchTarget } from '../contexts/CardSearchTarget'
import { listWishlist, getWishlistSettings, addToWishlist, removeFromWishlist, setObtained, updateNote, WISHLIST_CHANGED } from '../lib/wishlist'
import { cardThumb } from '../lib/images'
import CardZoomViewer from '../components/CardZoomViewer'
import ConfirmDialog from '../components/ConfirmDialog'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame } from '../lib/collectionEvents'

const BTN = 'text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300'
const SMALL_BTN = 'text-xs px-2 py-1 min-h-8 rounded-lg border transition-colors'

// Lista de desejos: /desejos (a minha) e /desejos/:userId (de outra pessoa, se for pública)
export default function WishlistPage() {
  const { userId: paramId } = useParams()
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const userId = paramId ?? session?.user?.id
  const viewerId = session?.user?.id ?? null
  const isOwner = !!viewerId && userId === viewerId

  const [items, setItems] = useState<WishlistItem[]>([])
  const [settings, setSettings] = useState<{ id: string; is_public: boolean } | null>(null)
  const [ownerName, setOwnerName] = useState<string | null>(null)
  const [status, setStatus] = useState('loading') // loading | ready | private | error
  const [notice, setNotice] = useState('')
  const [zoomUrl, setZoomUrl] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<WishlistItem | null>(null)
  const [removing, setRemoving] = useState(false)
  const [editingNote, setEditingNote] = useState<{ id: string; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const skipNoteSave = useRef(false) // Escape cancela: o blur que vem junto não grava
  useEffect(() => () => clearTimeout(flashTimer.current), [])
  function flash(msg: string) {
    clearTimeout(flashTimer.current)
    setNotice(msg)
    flashTimer.current = setTimeout(() => setNotice(''), 4000)
  }

  async function copyLink() {
    if (!userId || !await copyPublicLink('desejos', userId)) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Rota pública: espera o login ser recuperado antes de decidir se é o dono
  useEffect(() => {
    if (authLoading || !userId) return
    let cancelled = false
    setStatus('loading')
    ;(async () => {
      const [{ settings: s, error: sErr }, { items: list, error: lErr }] = await Promise.all([
        getWishlistSettings(userId, isOwner),
        listWishlist(userId),
      ])
      if (cancelled) return
      if (sErr || lErr) { setStatus('error'); return }
      // Sem configuração visível = lista privada (ou usuário inexistente) para quem não é o dono
      if (!isOwner && !s?.is_public) { setStatus('private'); return }
      setSettings(s ?? null)
      setItems(list ?? [])
      setStatus('ready')
      if (!isOwner && viewerId) {
        const { data } = await supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()
        if (!cancelled) setOwnerName(data?.display_name ?? null)
      }
    })().catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [userId, isOwner, authLoading, viewerId])

  // Carta adicionada pela busca do menu enquanto a página está aberta
  useEffect(() => {
    if (!isOwner) return
    let cancelled = false
    if (!userId) return
    const reload = () => listWishlist(userId).then(({ items: list, error }) => {
      if (cancelled) return
      if (error) flash(`Não foi possível atualizar a lista. ${error}`)
      else setItems(list ?? [])
    })
    window.addEventListener(WISHLIST_CHANGED, reload)
    return () => { cancelled = true; window.removeEventListener(WISHLIST_CHANGED, reload) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flash só mexe em estado local
  }, [isOwner, userId])

  // Relê a cada 15 s (sem aviso de erro); parado enquanto uma observação é editada ou uma remoção é confirmada
  useAutoRefresh(async ({ isStale }) => {
    if (!userId) return
    const { items: list, error } = await listWishlist(userId)
    if (!error && list && !isStale()) setItems(prev => keepIfSame(prev, list))
  }, { enabled: !!userId, key: userId ?? '', paused: !!editingNote || !!pendingRemove })

  const visibility = useFicharioVisibility({
    ficharioId: isOwner ? settings?.id : null,
    isPublic: !!settings?.is_public,
    onSaved: isPublic => setSettings(prev => (prev ? { ...prev, is_public: isPublic } : prev)),
    nome: 'sua lista de desejos',
    feminino: true,
    table: 'wishlist_settings',
  })

  // Nesta tela, escolher uma carta na busca do menu (inclusive pelo idioma) adiciona aos desejos, não à Pokédex
  useRegisterCardSearchTarget({
    enabled: isOwner,
    label: 'Desejos',
    onChoose: async prefill => {
      const { error, duplicate } = await addToWishlist(prefill)
      flash(error ? `Não foi possível adicionar. ${error}` : duplicate ? `${prefill.name} já está na lista.` : `${prefill.name} adicionada aos desejos.`)
    },
  })

  async function toggleObtained(item: WishlistItem) {
    const { obtained_at, error } = await setObtained(item.id, !item.obtained_at)
    if (error) { flash(`Não foi possível alterar. ${error}`); return }
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, obtained_at: obtained_at ?? null } : i)))
  }

  async function handleRemove() {
    if (!pendingRemove) return
    setRemoving(true)
    const err = await removeFromWishlist(pendingRemove.id)
    setRemoving(false)
    if (err) { flash(`Não foi possível remover. ${err}`); setPendingRemove(null); return }
    setItems(prev => prev.filter(i => i.id !== pendingRemove.id))
    setPendingRemove(null)
  }

  async function saveNote() {
    if (skipNoteSave.current || !editingNote) { skipNoteSave.current = false; return }
    const { id, text } = editingNote
    setEditingNote(null)
    const item = items.find(i => i.id === id)
    if ((item?.note ?? '') === text.trim()) return
    const err = await updateNote(id, text)
    if (err) { flash(`Não foi possível salvar a observação. ${err}`); return }
    setItems(prev => prev.map(i => (i.id === id ? { ...i, note: text.trim() || null } : i)))
  }

  if (status === 'loading') return <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol">Carregando…</div>
  if (status !== 'ready') return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">
        {status === 'private' ? 'Esta lista de desejos é privada ou não existe.' : 'Não foi possível carregar a lista. Verifique sua conexão.'}
      </p>
      <button onClick={() => navigate(viewerId ? '/' : '/login')} className="text-violet-600 font-semibold dark:text-violet-400">{viewerId ? '← Início' : 'Entrar'}</button>
    </div>
  )

  const missing = items.filter(i => !i.obtained_at)
  const obtained = items.filter(i => i.obtained_at)
  const title = isOwner ? 'Minha lista de desejos' : ownerName ? `Desejos de ${ownerName}` : 'Lista de desejos'

  const renderItem = (item: WishlistItem) => (
    <li key={item.id} className="flex flex-col gap-1.5">
      <button type="button" onClick={() => item.image_url && setZoomUrl(item.image_url)} aria-label={`Ver ${item.name} de perto`}
        className={`relative rounded-lg overflow-hidden bg-white shadow-sm aspect-[63/88] cursor-zoom-in dark:bg-[#161A2E] ${item.obtained_at ? 'opacity-60' : ''}`}>
        {item.image_url
          ? <img src={cardThumb(item.image_url, 140)} alt="" loading="lazy" className="w-full h-full object-contain" />
          : <span className="absolute inset-0 flex items-center justify-center p-2 text-xs text-gray-500 text-center dark:text-gray-400">{item.name}</span>}
        {item.obtained_at && <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold shadow dark:bg-emerald-500">✓</span>}
      </button>
      <p className="text-xs font-semibold text-gray-800 truncate dark:text-gray-200" title={item.name}>{item.name}</p>
      {item.collection && <p className="text-[11px] text-gray-500 truncate -mt-1 dark:text-gray-400" title={item.collection}>{item.collection}</p>}

      {isOwner && editingNote?.id === item.id ? (
        <textarea autoFocus rows={2} maxLength={500} value={editingNote.text} aria-label={`Observação de ${item.name}`}
          onChange={e => setEditingNote({ id: item.id, text: e.target.value })} onBlur={saveNote}
          onKeyDown={e => { if (e.key === 'Escape') { skipNoteSave.current = true; setEditingNote(null) } }}
          className="w-full text-xs border border-gray-200 rounded-lg px-2 py-1 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-violet-200 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:focus:ring-violet-500/40" />
      ) : item.note ? (
        isOwner ? (
          <button type="button" onClick={() => setEditingNote({ id: item.id, text: item.note ?? '' })} title="Clique para editar"
            aria-label={`Editar observação de ${item.name}: ${item.note}`}
            className="text-left text-[11px] text-gray-600 line-clamp-3 hover:text-violet-600 dark:text-gray-300 dark:hover:text-violet-400">{item.note}</button>
        ) : (
          <p className="text-[11px] text-gray-600 line-clamp-3 dark:text-gray-300" title={item.note}>{item.note}</p>
        )
      ) : null}

      {isOwner && (
        <div className="flex items-center gap-1 flex-wrap">
          <button type="button" onClick={() => toggleObtained(item)}
            className={`${SMALL_BTN} ${item.obtained_at
              ? 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10'
              : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-400/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10'}`}>
            {item.obtained_at ? 'Desfazer' : '✓ Consegui'}
          </button>
          {editingNote?.id !== item.id && !item.note && (
            <button type="button" onClick={() => setEditingNote({ id: item.id, text: '' })} aria-label={`Adicionar observação em ${item.name}`}
              className={`${SMALL_BTN} border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10`}>✎</button>
          )}
          <button type="button" onClick={() => setPendingRemove(item)} aria-label={`Remover ${item.name} da lista`}
            className={`${SMALL_BTN} ml-auto border-red-200 text-red-500 hover:bg-red-50 dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-500/10`}>✕</button>
        </div>
      )}
    </li>
  )

  const section = (label: string, list: WishlistItem[], empty: string) => (
    <section aria-label={label}>
      <h2 className="text-sm font-bold text-gray-700 mb-3 dark:text-gray-300">{label} <span className="font-normal text-gray-400 dark:text-gray-500">({list.length})</span></h2>
      {list.length
        ? <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(120px,1fr))]">{list.map(renderItem)}</ul>
        : <p className="text-sm text-gray-500 dark:text-gray-400">{empty}</p>}
    </section>
  )

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">⭐ {title}</h1>
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            {isOwner && (
              <button onClick={visibility.request} className={BTN}>{settings?.is_public ? '🌐 Pública' : '🔒 Privada'}</button>
            )}
            {settings?.is_public && (
              <button onClick={copyLink} className={BTN}>
                {copied ? '✓ Copiado!' : 'Copiar link'}
              </button>
            )}
            {!isOwner && <span className="text-xs text-gray-400 dark:text-gray-500">Somente leitura</span>}
          </div>
        </div>
      </header>

      <div className="flex-1 p-4 sm:p-6 flex flex-col gap-6">
        {section('Falta', missing, obtained.length
          ? 'Nenhuma carta faltando. 🎉'
          : isOwner
            ? 'Nada aqui ainda. Use "🔎 Buscar carta", abra uma carta e toque em "⭐ Quero essa".'
            : 'Esta lista ainda está vazia.')}
        {obtained.length > 0 && section('Conseguidas', obtained, '')}
      </div>

      {zoomUrl && <CardZoomViewer src={zoomUrl} onClose={() => setZoomUrl(null)} />}
      <ConfirmDialog {...visibility.dialogProps} />
      <ConfirmDialog open={!!pendingRemove} danger title="Remover da lista de desejos?"
        message={pendingRemove ? `"${pendingRemove.name}" sai da sua lista.` : ''}
        confirmLabel="Remover" busy={removing} busyLabel="Removendo…"
        onConfirm={handleRemove} onCancel={() => setPendingRemove(null)} />
      {notice && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-gray-900 text-white text-sm shadow-lg dark:bg-white dark:text-gray-900">{notice}</div>
      )}
    </div>
  )
}

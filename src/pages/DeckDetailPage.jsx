import { copyPublicLink } from '../lib/publicLink'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame } from '../lib/collectionEvents'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useFicharioVisibility } from '../hooks/useFicharioVisibility'
import { useRegisterCardSearchTarget } from '../contexts/CardSearchTarget'
import { pickCover, deckStats, addCardToDeck, setCardQuantity, setCover, renameDeck, deleteDeck, DECK_SIZE, MAX_COPIES } from '../lib/decks'
import { cardThumb } from '../lib/images'
import { getCardPrices, getRates, totalValue, formatBRL } from '../lib/prices'
import CardSearch from '../components/CardSearch'
import CardZoomViewer from '../components/CardZoomViewer'
import ConfirmDialog from '../components/ConfirmDialog'
import DeckCoverDialog from '../components/DeckCoverDialog'
import LikeButton from '../components/LikeButton'
import Comments from '../components/Comments'

const SECTIONS = [
  { key: 'Pokemon', label: 'Pokémon' },
  { key: 'Trainer', label: 'Treinador' },
  { key: 'Energy', label: 'Energia' },
  { key: null, label: 'Outras' },
]
const sectionOf = c => (['Pokemon', 'Trainer', 'Energy'].includes(c.category) ? c.category : null)

export default function DeckDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const [deck, setDeck] = useState(null)
  const [cards, setCards] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | notfound | error
  const [notice, setNotice] = useState('')
  const [zoomId, setZoomId] = useState(null) // carta aberta no zoom
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [copied, setCopied] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)

  const isOwner = !!session?.user?.id && deck?.user_id === session.user.id
  const [value, setValue] = useState(null) // { total, semPreco }

  // Valor do deck: preço de mercado (R$) de cada carta × quantidade
  const priceKey = cards.map(c => `${c.tcgdex_id}:${c.quantity}`).join('|')
  useEffect(() => {
    if (!cards.length) { setValue(null); return }
    let cancelled = false
    Promise.all([getCardPrices(cards.map(c => c.tcgdex_id)), getRates()])
      .then(([map, rates]) => { if (!cancelled) setValue(totalValue(cards, map, rates)) })
      .catch(() => { if (!cancelled) setValue(null) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula quando ids/quantidades mudam
  }, [priceKey])

  function flash(msg) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 4000)
  }

  // Rota pública: espera o login ser recuperado antes de decidir se o dono pode ver o deck privado
  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    setStatus('loading')
    async function load() {
      const { data: d, error } = await supabase.from('decks').select('id, user_id, name, is_public, cover_card_id, cover_image_url').eq('id', id).maybeSingle()
      if (error) throw error
      if (cancelled) return
      if (!d) { setStatus('notfound'); return }
      const { data: cs, error: cErr } = await supabase.from('deck_cards').select('*').eq('deck_id', id).order('created_at')
      if (cErr) throw cErr
      if (cancelled) return
      setDeck(d)
      setCards(cs ?? [])
      setStatus('ready')
    }
    load().catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [id, authLoading, session?.user?.id])

  const visibility = useFicharioVisibility({
    ficharioId: deck?.id,
    isPublic: !!deck?.is_public,
    onSaved: isPublic => { writeSeq.current++; setDeck(prev => ({ ...prev, is_public: isPublic })) }, // releitura em voo fica velha
    nome: 'este deck',
    table: 'decks',
  })

  // Gravações em andamento: a releitura automática não roda durante elas e descarta o que leu se uma começou no meio
  const writing = useRef(0)
  const writeSeq = useRef(0)
  async function tracked(write) {
    writing.current++
    writeSeq.current++
    try { return await write() } finally { writing.current-- }
  }

  // Releitura a cada 15 s (cartas adicionadas em outra aba ou aparelho aparecem sem recarregar)
  async function refreshDeck({ isStale }) {
    if (writing.current > 0) return
    const seq = writeSeq.current
    const [{ data: d, error }, { data: cs, error: cErr }] = await Promise.all([
      supabase.from('decks').select('id, user_id, name, is_public, cover_card_id, cover_image_url').eq('id', id).maybeSingle(),
      supabase.from('deck_cards').select('*').eq('deck_id', id).order('created_at'),
    ])
    if (error || cErr) throw error ?? cErr
    // Apagado agora, a tela já tem algo mais novo, trocou de deck ou entrou em edição enquanto lia
    if (!d || writing.current > 0 || seq !== writeSeq.current || isStale()) return
    setDeck(prev => keepIfSame(prev, d))
    setCards(prev => keepIfSame(prev, cs ?? []))
  }
  useAutoRefresh(refreshDeck, {
    key: id,
    enabled: status === 'ready',
    paused: editingName || coverOpen || confirmDelete || deleting || zoomId != null,
  })

  async function addCard(prefill) {
    const { card, isNew, error } = await tracked(() => addCardToDeck(id, cards, prefill))
    if (error) { flash(`Não foi possível adicionar a carta. ${error}`); return }
    setCards(prev => isNew ? [...prev, card] : prev.map(c => c.id === card.id ? card : c))
    flash(`${card.name} adicionada (${card.quantity}×).`)
  }
  const searchTarget = { label: 'Deck', onChoose: addCard }
  // A busca do menu também adiciona ao deck enquanto o dono está nesta tela
  useRegisterCardSearchTarget({ enabled: isOwner, label: 'Deck', onChoose: addCard })

  async function changeQuantity(card, delta) {
    const next = card.quantity + delta
    const previous = cards
    setCards(prev => next < 1 ? prev.filter(c => c.id !== card.id) : prev.map(c => c.id === card.id ? { ...c, quantity: next } : c))
    const err = await tracked(() => setCardQuantity(card.id, next))
    if (err) { setCards(previous); flash(`Não foi possível alterar a quantidade. ${err}`) }
  }

  async function chooseCover(card) {
    // Clicar na capa atual volta para a escolha automática
    const nextId = deck.cover_card_id === card.id ? null : card.id
    const err = await tracked(() => setCover(id, nextId))
    if (err) { flash(`Não foi possível trocar a capa. ${err}`); return }
    setDeck(prev => ({ ...prev, cover_card_id: nextId }))
  }

  async function commitRename() {
    setEditingName(false)
    const trimmed = nameInput.trim()
    if (!trimmed || trimmed === deck.name) return
    const err = await tracked(() => renameDeck(id, trimmed))
    if (err) { flash(`Não foi possível renomear. ${err}`); return }
    setDeck(prev => ({ ...prev, name: trimmed }))
  }

  async function handleDelete() {
    setDeleting(true)
    const err = await deleteDeck(id)
    setDeleting(false)
    if (err) { flash(`Não foi possível excluir. ${err}`); setConfirmDelete(false); return }
    navigate('/decks', { replace: true })
  }

  if (status === 'loading') return <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol">Carregando…</div>
  if (status !== 'ready') return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">{status === 'notfound' ? 'Deck não encontrado.' : 'Não foi possível carregar o deck. Verifique sua conexão.'}</p>
      <button onClick={() => navigate(session ? '/decks' : '/')} className="text-violet-600 font-semibold dark:text-violet-400">← Voltar</button>
    </div>
  )

  const cover = pickCover(cards, deck.cover_card_id)
  const { total, overLimit } = deckStats(cards)
  // Zoom: anterior/próxima seguem a ordem da tela (Pokémon, Treinador, Energia, Outras); no fim volta ao começo
  const zoomList = SECTIONS.flatMap(s => cards.filter(c => sectionOf(c) === s.key && c.image_url))
  const zoomIndex = zoomList.findIndex(c => c.id === zoomId)
  const zoomCard = zoomIndex >= 0 ? zoomList[zoomIndex] : null
  // Parte sempre da carta atual (cliques rápidos seguidos contam todos)
  const stepZoom = (id, delta) => {
    const i = zoomList.findIndex(c => c.id === id)
    return zoomList[(i + delta + zoomList.length) % zoomList.length].id
  }

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
          {session && <button onClick={() => navigate('/decks')} className="text-sm text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300">← Decks</button>}
          {isOwner && editingName ? (
            <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)} onBlur={commitRename}
              onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditingName(false) }}
              aria-label="Nome do deck"
              className="text-xl font-bold bg-transparent border-b-2 border-violet-400 focus:outline-none text-gray-900 dark:text-gray-100 min-w-0 w-56" />
          ) : (
            <h1 onClick={isOwner ? () => { setNameInput(deck.name); setEditingName(true) } : undefined}
              title={isOwner ? 'Clique para renomear' : undefined}
              className={`text-xl font-bold text-gray-900 dark:text-gray-100 ${isOwner ? 'cursor-pointer hover:text-violet-600 dark:hover:text-violet-400' : ''}`}>
              {deck.name}
            </h1>
          )}
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            {isOwner && <CardSearch variant="header" target={searchTarget} />}
            {isOwner && (
              <button onClick={() => setCoverOpen(true)} className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">
                🖼️ Capa
              </button>
            )}
            {isOwner && (
              <button onClick={visibility.request} className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">
                {deck.is_public ? '🌐 Público' : '🔒 Privado'}
              </button>
            )}
            {deck.is_public && (
              <button onClick={async () => {
                if (!await copyPublicLink('decks', id)) return
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              }}
                className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">
                {copied ? '✓ Copiado!' : 'Copiar link'}
              </button>
            )}
            {isOwner && (
              <button onClick={() => setConfirmDelete(true)} className="text-xs px-3 py-1 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-500/10">
                Excluir deck
              </button>
            )}
            <LikeButton key={deck.id} target={{ type: 'deck', id: deck.id }} isPublic={deck.is_public} />
            {!isOwner && <span className="text-xs text-gray-400 dark:text-gray-500">Somente leitura</span>}
          </div>
        </div>
      </header>

      <div className="flex-1 p-4 sm:p-6 flex flex-col gap-6">
        {/* Resumo: contador e avisos das regras */}
        <div className="superficie-vidro rounded-xl px-4 py-3 flex items-center gap-4 flex-wrap backdrop-blur-md">
          <span className={`text-lg font-bold ${total === DECK_SIZE ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-900 dark:text-gray-100'}`}>{total}/{DECK_SIZE} cartas</span>
          {total > DECK_SIZE && <span className="text-sm text-amber-600 dark:text-amber-400">Passou de {DECK_SIZE} cartas.</span>}
          {overLimit.length > 0 && <span className="text-sm text-amber-600 dark:text-amber-400">Mais de {MAX_COPIES} cópias: {overLimit.join(', ')}.</span>}
          {value && (
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              Valor: {formatBRL(value.total)}{value.semPreco > 0 && <span className="font-normal text-gray-500 dark:text-gray-400"> ({value.semPreco} sem preço)</span>}
            </span>
          )}
          {deck.cover_image_url
            ? <span className="text-sm text-gray-500 dark:text-gray-400 ml-auto">Capa: foto</span>
            : cover && <span className="text-sm text-gray-500 dark:text-gray-400 ml-auto">Capa: {cover.name}{deck.cover_card_id ? '' : ' (automática)'}</span>}
        </div>

        {cards.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">{isOwner ? 'Deck vazio. Use "🔎 Buscar carta" para adicionar cartas.' : 'Este deck ainda não tem cartas.'}</p>
        )}

        {SECTIONS.map(section => {
          const list = cards.filter(c => sectionOf(c) === section.key)
          if (!list.length) return null
          const count = list.reduce((s, c) => s + c.quantity, 0)
          return (
            <section key={section.label} aria-label={section.label}>
              <h2 className="text-sm font-bold text-gray-700 mb-3 dark:text-gray-300">{section.label} <span className="font-normal text-gray-400">({count})</span></h2>
              <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(120px,1fr))]">
                {list.map(card => {
                  const isCover = cover?.id === card.id
                  return (
                    <li key={card.id} className="flex flex-col gap-1.5">
                      <button type="button" onClick={() => card.image_url && setZoomId(card.id)} aria-label={`Ver ${card.name} de perto`}
                        className={`relative rounded-lg overflow-hidden bg-white shadow-sm aspect-[63/88] cursor-zoom-in dark:bg-[#161A2E] ${isCover ? 'ring-2 ring-amber-400' : ''}`}>
                        {card.image_url
                          ? <img src={cardThumb(card.image_url, 140)} alt="" className="w-full h-full object-contain" />
                          : <span className="absolute inset-0 flex items-center justify-center p-2 text-xs text-gray-500 text-center">{card.name}</span>}
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-xs font-bold shadow dark:bg-violet-500">×{card.quantity}</span>
                        {isCover && <span className="absolute top-1 left-1 text-sm" aria-hidden="true">⭐</span>}
                      </button>
                      <p className="text-xs font-semibold text-gray-800 truncate dark:text-gray-200" title={card.name}>{card.name}</p>
                      {isOwner && (
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => changeQuantity(card, -1)} aria-label={`Tirar uma ${card.name}`}
                            className="w-7 h-7 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10">−</button>
                          <button type="button" onClick={() => changeQuantity(card, 1)} aria-label={`Adicionar mais uma ${card.name}`}
                            className="w-7 h-7 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10">+</button>
                          {card.image_url && (
                            <button type="button" onClick={() => chooseCover(card)} title={isCover && deck.cover_card_id ? 'Voltar para a capa automática' : 'Usar como capa'}
                              aria-label={isCover && deck.cover_card_id ? 'Voltar para a capa automática' : `Usar ${card.name} como capa`}
                              className={`ml-auto w-7 h-7 rounded-lg border text-sm ${isCover ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15' : 'border-gray-200 hover:bg-gray-50 dark:border-white/15 dark:hover:bg-white/10'}`}>⭐</button>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}

        {(deck.is_public || isOwner) && <Comments key={deck.id} target={{ type: 'deck', id: deck.id }} ownerId={deck.user_id} isPublic={deck.is_public} />}
      </div>

      {zoomCard && (
        <CardZoomViewer
          src={zoomCard.image_url}
          alt={zoomCard.name}
          position={`${zoomIndex + 1} de ${zoomList.length}`}
          onPrev={zoomList.length > 1 ? () => setZoomId(id => stepZoom(id, -1)) : undefined}
          onNext={zoomList.length > 1 ? () => setZoomId(id => stepZoom(id, 1)) : undefined}
          onClose={() => setZoomId(null)}
        />
      )}
      <ConfirmDialog {...visibility.dialogProps} />
      {coverOpen && (
        <DeckCoverDialog userId={session.user.id} deck={deck} cards={cards}
          onSaved={change => { writeSeq.current++; setDeck(prev => ({ ...prev, ...change })); setCoverOpen(false); flash(Object.values(change)[0] ? 'Capa atualizada.' : 'Removido da capa.') }}
          onClose={() => setCoverOpen(false)} />
      )}
      <ConfirmDialog open={confirmDelete} danger title="Excluir este deck?"
        message={`"${deck.name}" e todas as suas cartas serão apagados. Isso não pode ser desfeito.`}
        confirmLabel="Excluir deck" busy={deleting} busyLabel="Excluindo…"
        onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      {notice && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-gray-900 text-white text-sm shadow-lg dark:bg-white dark:text-gray-900">{notice}</div>
      )}
    </div>
  )
}

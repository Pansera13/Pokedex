import { copyPublicLink } from '../lib/publicLink'
import type { CardGroup } from '../lib/deckCollection.ts'
import type { Session } from '@supabase/supabase-js'
import type { DeckCard } from '../lib/decks.ts'
import type { SourcePreference } from '../lib/deckCollection.ts'
import type { CardLegality, Format } from '../lib/deckLegality.ts'
import type { CardDetails } from '../lib/tcgdex.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCollection } from '../hooks/useCollection'
import { compareDeck } from '../lib/deckCollection'
import { addManyToWishlist, WISHLIST_BULK_MAX } from '../lib/wishlist'
import { useNavigate, useParams } from 'react-router-dom'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame, notifyCollectionChanged } from '../lib/collectionEvents'
import DeckSourcesDialog, { SourceSummary } from '../components/DeckSourcesDialog'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useFicharioVisibility } from '../hooks/useFicharioVisibility'
import { useRegisterCardSearchTarget } from '../contexts/CardSearchTarget'
import { pickCover, deckStats, addCardToDeck, setCardQuantity, setCover, renameDeck, deleteDeck, DECK_SIZE, MAX_COPIES, loadDeckLegality, deckFormats, FORMAT_LABELS } from '../lib/decks'
import DeckFormatBadges from '../components/DeckFormatBadges'
import OpeningHandDialog from '../components/OpeningHandDialog'
import { HAND_SIZE } from '../lib/openingHand'
import { cardThumb } from '../lib/images'
import { getCardPrices, getRates, totalValue, formatBRL, tcgdexRefOf } from '../lib/prices'
import CardSearch from '../components/CardSearch'
import CardZoomViewer from '../components/CardZoomViewer'
import ConfirmDialog from '../components/ConfirmDialog'
import DeckCoverDialog from '../components/DeckCoverDialog'
import LikeButton from '../components/LikeButton'
import ExportMenu from '../components/ExportMenu'
import Comments from '../components/Comments'

const SECTIONS = [
  { key: 'Pokemon', label: 'Pokémon' },
  { key: 'Trainer', label: 'Treinador' },
  { key: 'Energy', label: 'Energia' },
  { key: null, label: 'Outras' },
]
type DeckRow = { id: string; user_id: string; name: string; is_public: boolean; cover_card_id: string | null; cover_image_url: string | null }

const sectionOf = (c: DeckCard) => (c.category && ['Pokemon', 'Trainer', 'Energy'].includes(c.category) ? c.category : null)

// Escolhas de origem das cópias (só do próprio usuário; visitante sem login não tem)
async function readSources(deckId: string, userId: string | undefined): Promise<{ data: SourcePreference[] | null; error: unknown }> {
  if (!userId) return { data: [], error: null }
  const { data, error } = await supabase.from('deck_card_sources').select('card_ref, loose_quantity, overrides')
    .eq('deck_id', deckId).eq('user_id', userId).order('card_ref')
  return { data: data as SourcePreference[] | null, error }
}

export default function DeckDetailPage() {
  const { id } = useParams()
  const { session, loading: authLoading } = useAuth()
  return <DeckDetail key={`${id}:${session?.user.id}`} id={id ?? ''} session={session} authLoading={authLoading} />
}

function DeckDetail({ id, session, authLoading }: { id: string; session: Session | null; authLoading: boolean }) {
  const navigate = useNavigate()
  const [deck, setDeck] = useState<DeckRow | null>(null)
  const [cards, setCards] = useState<DeckCard[]>([])
  const [status, setStatus] = useState('loading') // loading | ready | notfound | error
  const [notice, setNotice] = useState('')
  const [zoomId, setZoomId] = useState<string | null>(null) // carta aberta no zoom
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [copied, setCopied] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [sources, setSources] = useState<SourcePreference[] | null>(null)
  const [sourceCardId, setSourceCardId] = useState<string | null>(null)
  const viewerId = session?.user.id
  const collection = useCollection(viewerId, { includePokedex: false })
  const comparison = useMemo(() => {
    if (!viewerId || !sources || collection.status !== 'ok') return null
    return compareDeck(cards.map(c => ({ ...c, tcgdex_ref: tcgdexRefOf(c) })), collection.items, sources)
  }, [cards, viewerId, collection.status, collection.items, sources])
  const sourceCard = cards.find(c => c.id === sourceCardId)

  const isOwner = !!session?.user?.id && deck?.user_id === session.user.id
  const [value, setValue] = useState<{ total: number; semPreco: number } | null>(null)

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

  // Legalidade (Standard / Expanded) pela TCGdex: relê só quando muda o conjunto de cartas, não a quantidade
  const [legality, setLegality] = useState<Map<string, CardLegality | null> | null>(null) // Map tcgdex_id → info | null
  const [legalityError, setLegalityError] = useState('')
  const [format, setFormat] = useState<Format>('standard') // formato que destaca as cartas
  const [handCards, setHandCards] = useState<DeckCard[] | null>(null) // simulador de mão inicial: retrato do deck ao abrir
  // Carta sem tcgdex_id usa o id lido da URL da imagem da TCGdex (como nos preços)
  const legalCards = cards.map(c => (c.tcgdex_id ? c : { ...c, tcgdex_id: tcgdexRefOf(c) }))
  const legalityKey = [...new Set(legalCards.map(c => c.tcgdex_id ?? `local:${c.id}`))].sort().join('|')
  useEffect(() => {
    let cancelled = false
    // Mantém o resultado anterior na tela até o novo chegar (sem piscar ao adicionar carta)
    loadDeckLegality(legalCards).then(map => {
      if (cancelled) return
      setLegality(map)
      const values = [...map.values()]
      setLegalityError(values.length > 0 && values.every(v => v === null) ? 'A TCGdex não respondeu; tente recarregar a página.' : '')
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relê quando o conjunto de cartas muda
  }, [legalityKey])

  function flash(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 4000)
  }

  async function sendMissing() {
    if (sending || !comparison?.wishes.length) return
    setSending(true)
    let added = 0
    try {
      const { wishes } = comparison
      for (let i = 0; i < wishes.length; i += WISHLIST_BULK_MAX) {
        const result = await addManyToWishlist(wishes.slice(i, i + WISHLIST_BULK_MAX))
        if (result.error) throw new Error(result.error)
        added += result.added ?? 0
      }
      flash(added === 0 ? 'Todas já estavam na Lista de desejos.'
        : added === 1 ? '1 carta adicionada à Lista de desejos.' : `${added} cartas adicionadas à Lista de desejos.`)
    } catch {
      flash('Não foi possível enviar todas as cartas. Tente novamente.')
    } finally {
      setSending(false)
    }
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
      const [{ data: cs, error: cErr }, prefs] = await Promise.all([
        supabase.from('deck_cards').select('*').eq('deck_id', id).order('created_at'),
        readSources(id, viewerId),
      ])
      if (cErr) throw cErr
      if (cancelled) return
      setDeck(d)
      setCards(cs ?? [])
      setSources(prefs.error ? null : prefs.data)
      setStatus('ready')
    }
    load().catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [id, authLoading, viewerId])

  const visibility = useFicharioVisibility({
    ficharioId: deck?.id,
    isPublic: !!deck?.is_public,
    onSaved: isPublic => { writeSeq.current++; setDeck(prev => (prev ? { ...prev, is_public: isPublic } : prev)) }, // releitura em voo fica velha
    nome: 'este deck',
    table: 'decks',
  })

  // Gravações em andamento: a releitura automática não roda durante elas e descarta o que leu se uma começou no meio
  const writing = useRef(0)
  const writeSeq = useRef(0)
  async function tracked<T>(write: () => PromiseLike<T>): Promise<T> {
    writing.current++
    writeSeq.current++
    try { return await write() } finally { writing.current-- }
  }

  // Releitura a cada 15 s (cartas adicionadas em outra aba ou aparelho aparecem sem recarregar)
  async function refreshDeck({ isStale }: { isStale: () => boolean }) {
    if (writing.current > 0) return
    const seq = writeSeq.current
    const [{ data: d, error }, { data: cs, error: cErr }, prefs] = await Promise.all([
      supabase.from('decks').select('id, user_id, name, is_public, cover_card_id, cover_image_url').eq('id', id).maybeSingle(),
      supabase.from('deck_cards').select('*').eq('deck_id', id).order('created_at'),
      readSources(id, viewerId),
    ])
    if (error || cErr) throw error ?? cErr
    // Apagado agora, a tela já tem algo mais novo, trocou de deck ou entrou em edição enquanto lia
    if (!d || writing.current > 0 || seq !== writeSeq.current || isStale()) return
    setDeck(prev => keepIfSame(prev, d))
    setCards(prev => keepIfSame(prev, cs ?? []))
    if (!prefs.error) setSources(prev => keepIfSame(prev, prefs.data))
  }
  useAutoRefresh(refreshDeck, {
    key: id,
    enabled: status === 'ready',
    paused: editingName || coverOpen || confirmDelete || deleting || zoomId != null || sourceCardId != null,
  })

  async function saveSources(row: Required<SourcePreference>) {
    const { data, error } = await tracked(() => supabase.from('deck_card_sources')
      .upsert({ ...row, user_id: viewerId, deck_id: id }, { onConflict: 'user_id,deck_id,card_ref' })
      .select('card_ref, loose_quantity, overrides').single())
    if (error || !data) throw error ?? new Error('Gravação não confirmada')
    setSources(prev => [...(prev ?? []).filter(item => item.card_ref !== row.card_ref), data as SourcePreference])
    notifyCollectionChanged()
  }

  async function addCard(prefill: CardDetails) {
    const { card, isNew, error } = await tracked(() => addCardToDeck(id, cards, prefill))
    if (error || !card) { flash(`Não foi possível adicionar a carta. ${error ?? ''}`.trim()); return }
    setCards(prev => isNew ? [...prev, card] : prev.map(c => c.id === card.id ? card : c))
    flash(`${card.name} adicionada (${card.quantity}×).`)
  }
  const searchTarget = { label: 'Deck', onChoose: addCard }
  // A busca do menu também adiciona ao deck enquanto o dono está nesta tela
  useRegisterCardSearchTarget({ enabled: isOwner, label: 'Deck', onChoose: addCard })

  async function changeQuantity(card: DeckCard, delta: number) {
    const next = card.quantity + delta
    const previous = cards
    setCards(prev => next < 1 ? prev.filter(c => c.id !== card.id) : prev.map(c => c.id === card.id ? { ...c, quantity: next } : c))
    const err = await tracked(() => setCardQuantity(card.id, next))
    if (err) { setCards(previous); flash(`Não foi possível alterar a quantidade. ${err}`) }
  }

  async function chooseCover(card: DeckCard) {
    if (!deck) return
    // Clicar na capa atual volta para a escolha automática
    const nextId = deck.cover_card_id === card.id ? null : card.id
    const err = await tracked(() => setCover(id, nextId))
    if (err) { flash(`Não foi possível trocar a capa. ${err}`); return }
    setDeck(prev => (prev ? { ...prev, cover_card_id: nextId } : prev))
  }

  async function commitRename() {
    setEditingName(false)
    const trimmed = nameInput.trim()
    if (!trimmed || trimmed === deck?.name) return
    const err = await tracked(() => renameDeck(id, trimmed))
    if (err) { flash(`Não foi possível renomear. ${err}`); return }
    setDeck(prev => (prev ? { ...prev, name: trimmed } : prev))
  }

  async function handleDelete() {
    setDeleting(true)
    const err = await deleteDeck(id)
    setDeleting(false)
    if (err) { flash(`Não foi possível excluir. ${err}`); setConfirmDelete(false); return }
    navigate('/decks', { replace: true })
  }

  if (status === 'loading') return <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol">Carregando…</div>
  if (status !== 'ready' || !deck) return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">{status === 'notfound' ? 'Deck não encontrado.' : 'Não foi possível carregar o deck. Verifique sua conexão.'}</p>
      <button onClick={() => navigate(session ? '/decks' : '/')} className="text-violet-600 font-semibold dark:text-violet-400">← Voltar</button>
    </div>
  )

  const cover = pickCover(cards, deck.cover_card_id)
  const { total, overLimit } = deckStats(cards)
  const formats = legality ? deckFormats(legalCards, legality) : null
  const chosen = formats?.[format]
  const illegalIds = new Set(chosen?.illegal ?? [])
  const reprintById = new Map((chosen?.viaReprint ?? []).map(r => [r.id, r]))
  // Zoom: anterior/próxima seguem a ordem da tela (Pokémon, Treinador, Energia, Outras); no fim volta ao começo
  const zoomList = SECTIONS.flatMap(s => cards.filter(c => sectionOf(c) === s.key && c.image_url))
  const zoomIndex = zoomList.findIndex(c => c.id === zoomId)
  const zoomCard = zoomIndex >= 0 ? zoomList[zoomIndex] : null
  // Parte sempre da carta atual (cliques rápidos seguidos contam todos)
  const stepZoom = (id: string, delta: number) => {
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
            {/* Deck público pode ser exportado por quem o vê (não tem dado de compra); fichário só pelo dono */}
            {session && <ExportMenu kind="deck" id={deck.id} title={deck.name} />}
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
          {cards.length > 0 && <DeckFormatBadges formats={formats} selected={format} onSelect={setFormat} error={legalityError} />}
          {cards.length > 0 && (
            <button type="button" onClick={() => setHandCards(cards)} disabled={total < HAND_SIZE}
              title={total < HAND_SIZE ? `O deck precisa de pelo menos ${HAND_SIZE} cartas` : 'Sortear 7 cartas do deck'}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-violet-300 text-violet-800 bg-white/60 hover:bg-violet-50 disabled:opacity-50 dark:bg-violet-500/10 dark:text-violet-200 dark:border-violet-400/40">
              🎲 Comprar mão
            </button>
          )}
          {handCards && <OpeningHandDialog cards={handCards} onClose={() => setHandCards(null)} />}
          {value && (
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              Valor: {formatBRL(value.total)}{value.semPreco > 0 && <span className="font-normal text-gray-500 dark:text-gray-400"> ({value.semPreco} sem preço)</span>}
            </span>
          )}
          {deck.cover_image_url
            ? <span className="text-sm text-gray-500 dark:text-gray-400 ml-auto">Capa: foto</span>
            : cover && <span className="text-sm text-gray-500 dark:text-gray-400 ml-auto">Capa: {cover.name}{deck.cover_card_id ? '' : ' (automática)'}</span>}
        </div>

        {viewerId && cards.length > 0 && (
          <section aria-label="Cópias disponíveis" className="superficie-vidro rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap text-sm text-gray-800 dark:text-gray-200">
            <div role="status">
              <h2 className="font-bold">Cópias disponíveis</h2>
              <p className="text-xs mb-1 text-gray-600 dark:text-gray-300">Só o Excesso entra automaticamente. Use “Ajustar cópias” para incluir cartas soltas ou escolher fichários.</p>
              {comparison ? (
                <p>
                  Tenho {total - comparison.missing - comparison.unknown} de {total}
                  {comparison.missing > 0
                    ? (comparison.missing === 1 ? ' · Falta 1 carta' : ` · Faltam ${comparison.missing} cartas`)
                    : !comparison.unknown && ' · Deck completo'}
                  {comparison.unknown > 0 && ` · Sem identificação: ${comparison.unknown}`}
                </p>
              ) : collection.status === 'error' ? 'Não foi possível consultar sua coleção.' : !sources ? 'Não foi possível consultar suas escolhas. Tentaremos novamente.' : 'Conferindo cartas…'}
            </div>
            {!!comparison && comparison.missing > 0 && (
              <button type="button" onClick={sendMissing} disabled={sending}
                className="rounded-lg px-3 py-2 font-semibold bg-violet-700 hover:bg-violet-800 text-white disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-700">
                {sending ? 'Adicionando…' : 'Adicionar faltantes à Lista de desejos'}
              </button>
            )}
          </section>
        )}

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
                  const needed = comparison?.byCard.get(card.id)
                  const isIllegal = illegalIds.has(card.id)
                  const reprint = reprintById.get(card.id)
                  return (
                    <li key={card.id} className="flex flex-col gap-1.5">
                      <button type="button" onClick={() => card.image_url && setZoomId(card.id)} aria-label={`Ver ${card.name} de perto`}
                        className={`relative rounded-lg overflow-hidden bg-white shadow-sm aspect-[63/88] cursor-zoom-in dark:bg-[#161A2E] ${isIllegal ? 'ring-2 ring-red-500' : isCover ? 'ring-2 ring-amber-400' : ''}`}>
                        {card.image_url
                          ? <img src={cardThumb(card.image_url, 140)} alt="" className="w-full h-full object-contain" />
                          : <span className="absolute inset-0 flex items-center justify-center p-2 text-xs text-gray-500 text-center">{card.name}</span>}
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-xs font-bold shadow dark:bg-violet-500">×{card.quantity}</span>
                        {isCover && <span className="absolute top-1 left-1 text-sm" aria-hidden="true">⭐</span>}
                      </button>
                      <p className="text-xs font-semibold text-gray-800 truncate dark:text-gray-200" title={card.name}>{card.name}</p>
                      {isIllegal && (
                        <span className="self-start rounded-md px-2 py-0.5 text-[11px] font-semibold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
                          title={`Esta impressão não é legal em ${FORMAT_LABELS[format]} e não há reimpressão legal com o mesmo nome.`}>
                          Fora do {FORMAT_LABELS[format]}
                        </span>
                      )}
                      {reprint && (
                        <span className="self-start rounded-md px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                          title={`Esta impressão não é legal em ${FORMAT_LABELS[format]}, mas vale pela reimpressão ${reprint.reprintId} (mesmo nome${card.category === 'Pokemon' ? ', HP, habilidades e ataques' : ''}).`}>
                          Legal pela reimpressão ({reprint.reprintId})
                        </span>
                      )}
                      {comparison && (
                        <>
                          <span className={`self-start rounded-md px-2 py-1 text-xs font-semibold ${needed === 0
                            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'}`}>
                            {needed == null ? 'Sem identificação' : needed === 0 ? '✓ Tenho' : needed === 1 ? 'Falta 1' : `Faltam ${needed}`}
                          </span>
                          <SourceSummary group={comparison.sources.get(card.id) as CardGroup} />
                          <button type="button" onClick={() => setSourceCardId(card.id)} aria-label={`Ajustar cópias de ${card.name}`}
                            className="mt-auto rounded-lg border border-violet-300 py-2 text-xs font-semibold text-violet-800 bg-white/60 hover:bg-violet-50 dark:bg-violet-500/10 dark:text-violet-200 dark:border-violet-400/40">
                            Ajustar cópias
                          </button>
                        </>
                      )}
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

      {sourceCard && comparison && (
        <DeckSourcesDialog card={sourceCard} group={comparison.sources.get(sourceCard.id) as CardGroup}
          onSave={saveSources} onClose={() => setSourceCardId(null)} />
      )}
      {zoomCard && (
        <CardZoomViewer
          src={zoomCard.image_url as string} // zoomList só tem cartas com imagem
          alt={zoomCard.name}
          position={`${zoomIndex + 1} de ${zoomList.length}`}
          onPrev={zoomList.length > 1 ? () => setZoomId(id => (id ? stepZoom(id, -1) : id)) : undefined}
          onNext={zoomList.length > 1 ? () => setZoomId(id => (id ? stepZoom(id, 1) : id)) : undefined}
          onClose={() => setZoomId(null)}
        />
      )}
      <ConfirmDialog {...visibility.dialogProps} />
      {coverOpen && (
        <DeckCoverDialog userId={session?.user.id ?? ''} deck={deck} cards={cards}
          onSaved={change => { writeSeq.current++; setDeck(prev => (prev ? { ...prev, ...change } : prev)); setCoverOpen(false); flash(Object.values(change)[0] ? 'Capa atualizada.' : 'Removido da capa.') }}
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

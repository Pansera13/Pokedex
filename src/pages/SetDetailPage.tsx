import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SetCard, SetWithCards } from '../lib/tcgdex.ts'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useSession } from '../contexts/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { getSetCards } from '../lib/tcgdex'
import { ownedBySet, ownsCard, isSecretCard, setTotals } from '../lib/sets'
import { listWishlist, addToWishlist, addManyToWishlist, WISHLIST_BULK_MAX, WISHLIST_CHANGED } from '../lib/wishlist'
import { cardThumb } from '../lib/images'
import ConfirmDialog from '../components/ConfirmDialog'
import SetProgressBar from '../components/SetProgressBar'

const FILTERS = [['todas', 'Todas'], ['tenho', 'Tenho'], ['faltam', 'Faltam']]
const NOTICE_MS = 4000
const ERROR_TEXT = 'text-sm text-red-500 dark:text-red-400'

type ViewCard = SetCard & { owned: boolean; secret: boolean }
type SetState = { status: 'loading' | 'missing' } | { status: 'error'; message: string } | ({ status: 'ok' } & SetWithCards)
type WishCard = (card: ViewCard) => void

const formatDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : null)

// known = a coleção já carregou (antes disso não marca "tenho"/"falta" nem deixa pedir ⭐)
const CardTile = memo(function CardTile({ card, known, wished, adding, onWish }: { card: ViewCard; known: boolean; wished: boolean; adding: boolean; onWish: WishCard }) {
  const missing = known && !card.owned
  return (
    <li className="flex flex-col gap-1 min-w-0">
      <div className={`relative rounded-lg overflow-hidden aspect-[63/88] bg-white/60 dark:bg-white/5 ${card.owned ? 'ring-2 ring-emerald-500 dark:ring-emerald-400' : ''}`}>
        {card.image_url
          ? <img src={cardThumb(card.image_url, 140)} alt="" loading="lazy"
              className={`w-full h-full object-contain ${missing ? 'grayscale opacity-40' : ''}`} />
          : <div className="w-full h-full flex items-center justify-center p-2 text-center text-xs text-gray-500 dark:text-gray-400">{card.name}</div>}
        {card.owned && (
          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center dark:bg-emerald-500" aria-hidden="true">✓</span>
        )}
        {missing && (
          <button type="button" onClick={() => onWish(card)} disabled={wished || adding}
            aria-label={wished ? `${card.name} já está na lista de desejos` : `Adicionar ${card.name} à lista de desejos`}
            title={wished ? 'Já está na lista de desejos' : 'Quero essa'}
            className={`absolute top-1 right-1 w-9 h-9 rounded-full text-base flex items-center justify-center shadow ${wished
              ? 'bg-amber-400 text-gray-900 dark:bg-amber-500'
              : 'bg-white/90 text-gray-500 hover:bg-amber-100 dark:bg-[#161A2E]/90 dark:text-gray-300 dark:hover:bg-amber-500/20'} disabled:cursor-default`}>
            {adding ? '…' : wished ? '★' : '☆'}
          </button>
        )}
      </div>
      <p className="text-[11px] text-gray-700 truncate dark:text-gray-300" title={card.name}>
        <span className="text-gray-400 dark:text-gray-500">#{card.localId}</span> {card.name}
        {known && <span className="sr-only">{card.owned ? ' (você tem)' : ' (falta)'}</span>}
      </p>
    </li>
  )
})

function CardSection({ title, cards, known, wished, adding, onWish }: {
  title: string | null; cards: ViewCard[]; known: boolean; wished: Set<string>; adding: string | null; onWish: WishCard
}) {
  if (!cards.length) return null
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{title} <span className="font-normal text-gray-400 dark:text-gray-500">({cards.length})</span></h2>}
      <ul className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-3">
        {cards.map(c => <CardTile key={c.id} card={c} known={known} wished={wished.has(c.id)} adding={adding === c.id} onWish={onWish} />)}
      </ul>
    </section>
  )
}

// Lista de desejos do usuário (ids da TCGdex), atualizada quando outra tela adiciona algo
function useWishedIds(userId: string) {
  const [wished, setWished] = useState(() => new Set<string>())
  useEffect(() => {
    let cancelled = false
    let seq = 0
    const load = () => {
      const n = ++seq
      listWishlist(userId)
        .then(r => { if (!cancelled && n === seq && r.items) setWished(new Set(r.items.map(i => i.tcgdex_id))) })
        .catch(() => {}) // sem rede: fica a última lista conhecida (o lote ignora repetidas no banco)
    }
    load()
    window.addEventListener(WISHLIST_CHANGED, load) // "Quero essa" da busca do menu também conta
    return () => { cancelled = true; window.removeEventListener(WISHLIST_CHANGED, load) }
  }, [userId])
  return [wished, setWished] as const
}

// Remonta ao trocar de set (voltar/avançar): nenhum estado do set anterior fica para trás
export default function SetDetailPage() {
  const { id } = useParams()
  return <SetDetail key={id} id={id ?? ''} />
}

// /sets/:id: cartas do set, quais o usuário tem, duas barras (oficiais e secretas) e atalho para a lista de desejos
function SetDetail({ id }: { id: string }) {
  const session = useSession()
  const userId = session.user.id
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = FILTERS.some(([k]) => k === searchParams.get('filtro')) ? searchParams.get('filtro') as string : 'todas'
  const collection = useCollection(userId)
  const known = collection.status === 'ok'
  const [set, setSet] = useState<SetState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0) // "Tentar de novo"
  const [wished, setWished] = useWishedIds(userId)
  const [adding, setAdding] = useState<string | null>(null) // carta sendo adicionada (uma por vez)
  const [confirmAll, setConfirmAll] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  useEffect(() => {
    let cancelled = false
    setSet({ status: 'loading' })
    getSetCards(id)
      .then(data => { if (!cancelled) setSet(data ? { status: 'ok', ...data } : { status: 'missing' }) })
      .catch((err: Error) => { if (!cancelled) setSet({ status: 'error', message: err.message }) })
    return () => { cancelled = true }
  }, [id, attempt])

  const owned = useMemo(() => (known ? ownedBySet(collection.items).get(id) : null), [known, collection, id])
  const view = useMemo(() => {
    if (set.status !== 'ok') return null
    const cards: ViewCard[] = set.cards.map(c => ({ ...c, owned: ownsCard(owned, c.localId), secret: isSecretCard(c.localId, set.official, set.total) }))
    const { mainTotal, secretTotal } = setTotals(set.official, set.total)
    const mainCards = cards.filter(c => !c.secret)
    const secretCards = cards.filter(c => c.secret)
    return {
      cards, mainCards, secretCards, mainTotal, secretTotal,
      mainHave: Math.min(mainCards.filter(c => c.owned).length, mainTotal),
      secretHave: Math.min(secretCards.filter(c => c.owned).length, secretTotal),
    }
  }, [set, owned])

  const missingToAdd = useMemo(() => (view && known ? view.cards.filter(c => !c.owned && !wished.has(c.id)) : []), [view, known, wished])
  const visible = (list: ViewCard[]) => (!known || filter === 'todas' ? list : list.filter(c => (filter === 'tenho' ? c.owned : !c.owned)))

  function flash(msg: string) {
    clearTimeout(noticeTimer.current)
    setNotice(msg)
    noticeTimer.current = setTimeout(() => setNotice(''), NOTICE_MS)
  }

  const setName = set.status === 'ok' ? set.name : ''
  const toWish = (c: ViewCard) => ({ tcgdexId: c.id, name: c.name, image_url: c.image_url, collection: setName, setName })

  // Referência estável para as cartas memoizadas não renderizarem de novo a cada mudança da página
  const wishRef = useRef<WishCard | null>(null)
  const addingRef = useRef(false) // trava clique duplo antes do re-render
  async function doWish(card: ViewCard) {
    if (addingRef.current) return
    addingRef.current = true
    setAdding(card.id)
    try {
      const r = await addToWishlist(toWish(card))
      if (r.error) { flash(`Não foi possível adicionar. ${r.error}`); return }
      setWished(prev => new Set(prev).add(card.id))
      flash(r.duplicate ? `${card.name} já estava na lista de desejos.` : `${card.name} entrou na lista de desejos.`)
    } catch (err) {
      flash(`Não foi possível adicionar. ${(err as Error).message}`)
    } finally {
      addingRef.current = false
      setAdding(null)
    }
  }
  useEffect(() => { wishRef.current = doWish })
  const handleWish = useCallback((card: ViewCard) => wishRef.current?.(card), [])

  async function handleAddAll() {
    setBulkBusy(true)
    setBulkError('')
    try {
      const batch = missingToAdd.slice(0, WISHLIST_BULK_MAX)
      const r = await addManyToWishlist(batch.map(toWish))
      if (r.error) { setBulkError(`Não foi possível adicionar. ${r.error}`); return }
      setWished(prev => new Set([...prev, ...batch.map(c => c.id)]))
      setConfirmAll(false)
      flash(`${r.added} ${r.added === 1 ? 'carta entrou' : 'cartas entraram'} na lista de desejos.`)
    } catch (err) {
      setBulkError(`Não foi possível adicionar. ${(err as Error).message}`)
    } finally {
      setBulkBusy(false)
    }
  }

  // Mensagem quando o filtro não deixa nenhuma carta (olhando as duas seções juntas)
  function emptyMessage() {
    if (!view || view.cards.length === 0) return 'Este set não tem cartas cadastradas.'
    if (visible(view.mainCards).length + visible(view.secretCards).length > 0) return null
    if (filter === 'tenho') return 'Você ainda não tem cartas deste set.'
    return view.secretTotal ? 'Nenhuma carta faltando, nem as secretas. Set completo! 🎉' : 'Nenhuma carta faltando. Set completo! 🎉'
  }
  const empty = set.status === 'ok' ? emptyMessage() : null

  return (
    <div className="min-h-full bg-por-do-sol">
      <div className="max-w-5xl mx-auto px-4 py-5 flex flex-col gap-4">
        <Link to="/sets" className="text-sm text-violet-700 hover:underline self-start dark:text-violet-300">← Todos os sets</Link>

        {set.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando o set…</p>}
        {set.status === 'missing' && <p role="alert" className="text-sm text-gray-600 dark:text-gray-300">Set não encontrado na TCGdex.</p>}
        {set.status === 'error' && (
          <div role="alert" className="flex flex-wrap items-center gap-2">
            <p className={ERROR_TEXT}>Não foi possível carregar o set. {set.message}</p>
            <button type="button" onClick={() => setAttempt(a => a + 1)}
              className="px-3 py-1 rounded-lg text-sm border border-gray-200 text-gray-700 hover:bg-white/60 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">Tentar de novo</button>
          </div>
        )}

        {set.status === 'ok' && view && (
          <>
            <header className="card-por-do-sol rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {set.logo && <img src={set.logo} alt="" className="h-12 w-24 object-contain shrink-0" onError={e => { e.currentTarget.style.display = 'none' }} />}
                <div className="min-w-0">
                  <h1 className="text-xl font-bold text-gray-900 truncate dark:text-gray-100">{set.name}</h1>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {[set.serie, formatDate(set.releaseDate), `${view.mainTotal} ${view.secretTotal ? 'oficiais' : 'cartas'}${view.secretTotal ? ` + ${view.secretTotal} secretas` : ''}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              {set.partial && <p className="text-xs text-amber-700 dark:text-amber-300">A parte em inglês não respondeu; pode faltar alguma carta. Recarregue mais tarde.</p>}
              {collection.status === 'loading' && <p role="status" className="text-xs text-gray-500 dark:text-gray-400">Conferindo sua coleção…</p>}
              {collection.status === 'error' && <p role="alert" className="text-xs text-red-500 dark:text-red-400">Não foi possível ler sua coleção. {collection.message}</p>}
              {known && (
                <div className="flex flex-col gap-2">
                  <SetProgressBar label={view.secretTotal ? 'Cartas do set' : 'Cartas'} have={view.mainHave} total={view.mainTotal} />
                  {view.secretTotal > 0 && <SetProgressBar label="Cartas secretas" have={view.secretHave} total={view.secretTotal} tone="secret" />}
                </div>
              )}
              {known && missingToAdd.length > 0 && (
                <button type="button" onClick={() => { setBulkError(''); setConfirmAll(true) }}
                  className="self-start px-3 py-1.5 rounded-xl text-sm font-semibold bg-amber-400 text-gray-900 hover:bg-amber-300 dark:bg-amber-500 dark:hover:bg-amber-400">
                  <span aria-hidden="true">⭐ </span>Adicionar as {missingToAdd.length} que faltam à Lista de desejos
                </button>
              )}
            </header>

            <div role="group" aria-label="Filtrar cartas" className="flex gap-1 p-1 rounded-xl superficie-vidro backdrop-blur-md">
              {FILTERS.map(([k, label]) => (
                <button key={k} type="button" aria-pressed={filter === k} disabled={!known && k !== 'todas'}
                  onClick={() => setSearchParams(k === 'todas' ? {} : { filtro: k }, { replace: true })}
                  className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${filter === k ? 'bg-violet-600 text-white dark:bg-violet-500' : 'text-gray-600 hover:bg-white/60 dark:text-gray-300 dark:hover:bg-white/10'}`}>
                  {label}
                </button>
              ))}
            </div>

            {empty && <p className="text-sm text-gray-500 dark:text-gray-400">{empty}</p>}
            <CardSection title={view.secretCards.length ? 'Cartas do set' : null} cards={visible(view.mainCards)} known={known} wished={wished} adding={adding} onWish={handleWish} />
            <CardSection title="Cartas secretas" cards={visible(view.secretCards)} known={known} wished={wished} adding={adding} onWish={handleWish} />
          </>
        )}
      </div>

      <ConfirmDialog open={confirmAll} title="Adicionar à lista de desejos?"
        message={`${Math.min(missingToAdd.length, WISHLIST_BULK_MAX)} cartas de ${setName || 'este set'} que você não tem entram na sua lista de desejos.${missingToAdd.length > WISHLIST_BULK_MAX ? ` (máximo de ${WISHLIST_BULK_MAX} por vez)` : ''}`}
        confirmLabel="Adicionar" busy={bulkBusy} busyLabel="Adicionando…" error={bulkError}
        onConfirm={handleAddAll} onCancel={() => setConfirmAll(false)} />
      {/* Sempre montado: leitores de tela anunciam quando o texto muda */}
      <p role="status" aria-live="polite"
        className={notice ? 'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm shadow-lg dark:bg-white dark:text-gray-900' : 'sr-only'}>
        {notice}
      </p>
    </div>
  )
}

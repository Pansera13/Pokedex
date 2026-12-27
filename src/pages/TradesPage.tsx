import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Market, Person, StoredTradeCard, Trade, TradeCard } from '../lib/trades.ts'
import { useSearchParams } from 'react-router-dom'
import { useSession } from '../contexts/AuthContext'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame } from '../lib/collectionEvents'
import { loadMarket, buildSuggestions, searchExcess, listTrades, respondTrade, cancelTrade, confirmTrade, markTradesSeen, TRADES_CHANGED } from '../lib/trades'
import { cardThumb } from '../lib/images'
import TradeDialog from '../components/TradeDialog'

const TABS = [['sugestoes', 'Sugestões'], ['recebidas', 'Recebidas'], ['enviadas', 'Enviadas']]
type MarketState = { status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ok' } & Market)
type TradesState = { status: 'loading' | 'ok' | 'error' | 'unavailable'; list: Trade[]; message?: string }
type TradeAction = 'accept' | 'decline' | 'cancel' | 'confirm'

const STATUS: Record<string, [string, string]> = {
  pending: ['Aguardando resposta', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  accepted: ['Aceita — falta confirmar', 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'],
  completed: ['Troca concluída', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  declined: ['Recusada', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-400'],
  cancelled: ['Cancelada', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-400'],
}
const BTN = 'text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors disabled:opacity-50'
const slotKey = (c: { folha_id: string | null; slot: number | null }) => `${c.folha_id}:${c.slot}`

function Thumbs({ cards, label }: { cards: StoredTradeCard[]; label: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold text-gray-500 mb-1 dark:text-gray-400">{label}</p>
      {cards.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {cards.map((c, i) => (
            <li key={i} className="w-12" title={`${c.name}${c.quantity > 1 ? ` ×${c.quantity}` : ''}`}>
              <div className="relative rounded overflow-hidden aspect-[63/88] bg-white dark:bg-[#161A2E]">
                <img src={cardThumb(c.image_url, 80)} alt={c.name} loading="lazy" className="w-full h-full object-contain" />
                {c.quantity > 1 && <span className="absolute bottom-0 right-0 px-1 text-[9px] font-bold bg-violet-600 text-white rounded-tl">×{c.quantity}</span>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-gray-400 dark:text-gray-500">Nada</p>}
    </div>
  )
}

// Uma proposta (recebida ou enviada) com as ações possíveis para mim
function TradeCard({ trade, userId, onAction, busy }: { trade: Trade; userId: string; onAction: (trade: Trade, action: TradeAction) => void; busy: boolean }) {
  const mine = trade.proposer_id === userId
  const other = mine ? trade.receiverName : trade.proposerName
  const iGive = mine ? trade.offer : trade.request
  const iGet = mine ? trade.request : trade.offer
  const iConfirmed = mine ? trade.proposer_confirmed : trade.receiver_confirmed
  const theyConfirmed = mine ? trade.receiver_confirmed : trade.proposer_confirmed
  const [label, cls] = STATUS[trade.status] ?? [trade.status, '']
  return (
    <li className="superficie-vidro rounded-2xl border border-white/80 px-4 py-3 backdrop-blur-md flex flex-col gap-3 dark:border-white/10">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{mine ? `Para ${other}` : `De ${other}`}</p>
        <span className={`text-[11px] px-2 py-0.5 rounded-full ${cls}`}>{label}</span>
        <time dateTime={trade.updated_at} className="ml-auto text-[11px] text-gray-400 dark:text-gray-500">{new Date(trade.updated_at).toLocaleDateString('pt-BR')}</time>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Thumbs cards={iGet} label="Você recebe" />
        <Thumbs cards={iGive} label="Você dá" />
      </div>
      {trade.message && <p className="text-sm text-gray-700 bg-white/60 rounded-lg px-3 py-2 whitespace-pre-wrap break-words dark:bg-white/5 dark:text-gray-300">“{trade.message}”</p>}
      {trade.status === 'accepted' && (
        <p className="text-xs text-gray-600 dark:text-gray-400">
          {iConfirmed ? '✓ Você confirmou.' : 'Você ainda não confirmou.'} {theyConfirmed ? `✓ ${other} confirmou.` : `${other} ainda não confirmou.`}
          {' '}Quando os dois confirmarem, as cartas saem do Excesso de cada um.
        </p>
      )}
      <div className="flex flex-wrap gap-2 justify-end">
        {trade.status === 'pending' && !mine && (
          <>
            <button type="button" disabled={busy} onClick={() => onAction(trade, 'decline')} className={`${BTN} border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10`}>Recusar</button>
            <button type="button" disabled={busy} onClick={() => onAction(trade, 'accept')} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600`}>Aceitar</button>
          </>
        )}
        {trade.status === 'pending' && mine && (
          <button type="button" disabled={busy} onClick={() => onAction(trade, 'cancel')} className={`${BTN} border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10`}>Cancelar proposta</button>
        )}
        {trade.status === 'accepted' && (
          <>
            <button type="button" disabled={busy} onClick={() => onAction(trade, 'cancel')} className={`${BTN} border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10`}>Desistir</button>
            {!iConfirmed && (
              <button type="button" disabled={busy} onClick={() => onAction(trade, 'confirm')} className={`${BTN} bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600`}>Confirmar troca realizada</button>
            )}
          </>
        )}
      </div>
    </li>
  )
}

// Uma pessoa nas sugestões ou na busca
function PersonRow({ person, have, want, haveLabel = 'Tem no Excesso (você quer)', onPropose }: {
  person: Person; have: TradeCard[]; want?: TradeCard[]; haveLabel?: string; onPropose: () => void
}) {
  return (
    <li className="superficie-vidro rounded-2xl border border-white/80 px-4 py-3 backdrop-blur-md flex flex-col gap-3 dark:border-white/10">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{person.name ?? 'Usuário'}</p>
        {have.length > 0 && (want?.length ?? 0) > 0 && <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">combina nos dois sentidos</span>}
        <button type="button" onClick={onPropose} disabled={!person.excessPublic && !want?.length}
          className={`${BTN} ml-auto bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600`}>Propor troca</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Thumbs cards={have} label={haveLabel} />
        {want && <Thumbs cards={want} label="Quer (você tem no Excesso)" />}
      </div>
    </li>
  )
}

// /trocas: sugestões (cruzando Excesso × desejos), busca por Pokémon e propostas recebidas/enviadas
export default function TradesPage() {
  const session = useSession()
  const userId = session.user.id
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some(([k]) => k === searchParams.get('aba')) ? searchParams.get('aba') as string : 'sugestoes'
  const [market, setMarket] = useState<MarketState>({ status: 'loading' })
  const [trades, setTrades] = useState<TradesState>({ status: 'loading', list: [] })
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{ person: Person; theirCards: TradeCard[]; myCards: TradeCard[] } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null) // troca com ação em andamento
  const acting = useRef(false) // trava contra clique duplo antes do re-render
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(flashTimer.current), [])
  const [notice, setNotice] = useState('')

  // Cada carga ganha um número: resposta antiga não sobrescreve a mais nova
  const tradesReq = useRef(0)
  const marketReq = useRef(0)
  const reloadTrades = useCallback(async () => {
    const n = ++tradesReq.current
    let next: TradesState
    try {
      const r = await listTrades(userId)
      next = 'unavailable' in r ? { status: 'unavailable', list: [] } : 'error' in r ? { status: 'error', list: [], message: r.error } : { status: 'ok', list: r.trades }
    } catch (err) { next = { status: 'error', list: [], message: (err as Error).message } }
    if (n === tradesReq.current) setTrades(next)
  }, [userId])

  const reloadMarket = useCallback(async () => {
    const n = ++marketReq.current
    let next: MarketState
    try {
      const r = await loadMarket(userId)
      next = 'error' in r ? { status: 'error', message: r.error } : { status: 'ok', ...r }
    } catch (err) { next = { status: 'error', message: (err as Error).message } }
    if (n === marketReq.current) setMarket(next)
  }, [userId])

  useEffect(() => { reloadMarket(); reloadTrades() }, [reloadMarket, reloadTrades])

  // Relê as propostas a cada 15 s. Só troca a lista quando a leitura dá certo (falha passageira não vira tela de erro);
  // parado com a janela de proposta aberta ou durante uma ação
  useAutoRefresh(async ({ isStale }) => {
    const n = ++tradesReq.current
    const r = await listTrades(userId)
    if (!('trades' in r) || n !== tradesReq.current || isStale()) return
    setTrades(prev => keepIfSame<TradesState>(prev, { status: 'ok', list: r.trades }))
  }, { key: userId, paused: !!dialog || !!busyId })

  // Abrir "Recebidas" zera as novas do contador do menu
  useEffect(() => {
    if (tab !== 'recebidas' || trades.status !== 'ok') return
    if (!trades.list.some(t => t.receiver_id === userId && !t.seen_by_receiver)) return
    markTradesSeen().then(r => {
      if (r.error) return
      setTrades(prev => ({ ...prev, list: prev.list.map(t => (t.receiver_id === userId ? { ...t, seen_by_receiver: true } : t)) }))
      window.dispatchEvent(new Event(TRADES_CHANGED))
    })
  }, [tab, trades, userId])

  const suggestions = useMemo(() => (market.status === 'ok' ? buildSuggestions(market) : []), [market])
  const results = useMemo(() => (market.status === 'ok' && search.trim().length >= 2 ? searchExcess(market, search) : null), [market, search])

  function flash(msg: string) {
    clearTimeout(flashTimer.current)
    setNotice(msg)
    flashTimer.current = setTimeout(() => setNotice(''), 4000)
  }

  // Abre a proposta já com as cartas que combinam marcadas (as dele que eu quero e as minhas que ele quer)
  function openDialog(person: Person, highlight: TradeCard[] = []) {
    const hits = new Map<string, TradeCard['match']>(highlight.map(c => [slotKey(c), c.match ?? 'search']))
    const theirCards = person.excess.map(c => (hits.has(slotKey(c)) ? { ...c, match: hits.get(slotKey(c)) } : c))
      .sort((a, b) => Number(!!b.match) - Number(!!a.match))
    const sug = suggestions.find(s => s.person.id === person.id)
    const wants = new Map((sug?.theyWant ?? []).map(c => [slotKey(c), c.match]))
    const myCards = (market.status === 'ok' ? market.myExcess : []).map(c => (wants.has(slotKey(c)) ? { ...c, match: wants.get(slotKey(c)) } : c))
      .sort((a, b) => Number(!!b.match) - Number(!!a.match))
    setDialog({ person, theirCards, myCards })
  }

  async function onAction(trade: Trade, action: TradeAction) {
    if (acting.current) return
    acting.current = true
    setBusyId(trade.id)
    try {
      const r = action === 'accept' ? await respondTrade(trade.id, true)
        : action === 'decline' ? await respondTrade(trade.id, false)
        : action === 'cancel' ? await cancelTrade(trade.id)
        : await confirmTrade(trade.id)
      if (r.error) { flash(`Não foi possível. ${r.error}`); return }
      if (r.status === 'completed') { flash('Troca concluída! As cartas saíram do Excesso de cada um.'); reloadMarket() }
      await reloadTrades() // os botões só voltam depois do status novo
      window.dispatchEvent(new Event(TRADES_CHANGED))
    } catch (err) {
      flash(`Não foi possível. ${(err as Error).message}`)
    } finally {
      acting.current = false
      setBusyId(null)
    }
  }

  const received = trades.list.filter(t => t.receiver_id === userId)
  const sent = trades.list.filter(t => t.proposer_id === userId)
  const open = (list: Trade[]) => list.filter(t => t.status === 'pending' || t.status === 'accepted').length

  return (
    <div className="min-h-full bg-por-do-sol">
      <div className="max-w-3xl mx-auto px-4 py-5 flex flex-col gap-4">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">🤝 Trocas</h1>
        <div role="tablist" aria-label="Trocas" className="flex gap-1 p-1 rounded-xl superficie-vidro backdrop-blur-md">
          {TABS.map(([k, label]) => {
            const n = k === 'recebidas' ? open(received) : k === 'enviadas' ? open(sent) : 0
            return (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setSearchParams({ aba: k }, { replace: true })}
                className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${tab === k ? 'bg-violet-600 text-white dark:bg-violet-500' : 'text-gray-600 hover:bg-white/60 dark:text-gray-300 dark:hover:bg-white/10'}`}>
                {label}{n > 0 ? ` (${n})` : ''}
              </button>
            )
          })}
        </div>

        {trades.status === 'unavailable' && (
          <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">As trocas ainda não estão ativadas no banco (falta rodar docs/sql/add_trades.sql).</p>
        )}

        {tab === 'sugestoes' && (
          <>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Pesquisar Pokémon no Excesso das pessoas… (ex.: Pikachu)"
              aria-label="Pesquisar Pokémon no Excesso público"
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-200 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
            {market.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Procurando trocas…</p>}
            {market.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar. {market.message}</p>}
            {market.status === 'ok' && results && (
              results.length ? (
                <ul className="flex flex-col gap-3">
                  {results.map(r => <PersonRow key={r.person.id} person={r.person} have={r.cards} haveLabel="Tem no Excesso" onPropose={() => openDialog(r.person, r.cards)} />)}
                </ul>
              ) : <p className="text-sm text-gray-500 dark:text-gray-400">Ninguém com Excesso público tem esse Pokémon.</p>
            )}
            {market.status === 'ok' && !results && (
              suggestions.length ? (
                <ul className="flex flex-col gap-3">
                  {suggestions.map(s => <PersonRow key={s.person.id} person={s.person} have={s.theyHave} want={s.theyWant} onPropose={() => openDialog(s.person, s.theyHave)} />)}
                </ul>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Nenhuma sugestão por enquanto. Elas aparecem quando alguém com Excesso público tem cartas da sua lista de desejos,
                  ou quando alguém com lista de desejos pública quer cartas do seu Excesso. Use a busca acima para procurar um Pokémon.
                </p>
              )
            )}
          </>
        )}

        {tab !== 'sugestoes' && trades.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando…</p>}
        {tab !== 'sugestoes' && trades.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar as propostas. {trades.message}</p>}
        {tab !== 'sugestoes' && trades.status === 'ok' && (
          (tab === 'recebidas' ? received : sent).length
            ? <ul className="flex flex-col gap-3">{(tab === 'recebidas' ? received : sent).map(t => <TradeCard key={t.id} trade={t} userId={userId} onAction={onAction} busy={busyId === t.id} />)}</ul>
            : <p className="text-sm text-gray-500 dark:text-gray-400">{tab === 'recebidas' ? 'Nenhuma proposta recebida.' : 'Você ainda não mandou propostas.'}</p>
        )}
      </div>

      {dialog && (
        <TradeDialog {...dialog} onClose={() => setDialog(null)}
          onSent={() => { setDialog(null); flash('Proposta enviada!'); reloadTrades(); setSearchParams({ aba: 'enviadas' }, { replace: true }) }} />
      )}
      {notice && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-gray-900 text-white text-sm shadow-lg dark:bg-white dark:text-gray-900">{notice}</div>
      )}
    </div>
  )
}

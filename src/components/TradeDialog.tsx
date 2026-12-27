import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { proposeTrade, TRADE_MESSAGE_MAX, TRADE_CARDS_MAX } from '../lib/trades'
import { cardThumb } from '../lib/images'
import type { Person, TradeCard } from '../lib/trades.ts'

type Picked = Map<string, number> // carta (folha:espaço) → cópias escolhidas

const key = (c: TradeCard) => `${c.folha_id}:${c.slot}`
const LANG: Record<string, string> = { PT_BR: 'PT', EN: 'EN', JA: 'JA', KO: 'KO', OTHER: '—' }
const MATCH_LABEL: Record<string, string> = { exact: 'na lista', similar: 'parecida', search: 'buscada' }
const MATCH_STYLE: Record<string, string> = { exact: 'bg-emerald-600 text-white', similar: 'bg-amber-400 text-gray-900', search: 'bg-sky-600 text-white' }

// Lista de cartas com marcar/desmarcar e quantas trocar (até a quantidade que existe no Excesso)
function CardPicker({ title, cards, picked, setPicked, empty, onLimit }: {
  title: string; cards: TradeCard[]; picked: Picked; setPicked: (update: (prev: Picked) => Picked) => void; empty: string; onLimit?: () => void
}) {
  const toggle = (c: TradeCard) => setPicked(prev => {
    const next = new Map(prev)
    if (next.has(key(c))) next.delete(key(c))
    else if (next.size < TRADE_CARDS_MAX) next.set(key(c), 1)
    else onLimit?.()
    return next
  })
  const setTake = (c: TradeCard, n: number) => setPicked(prev => new Map(prev).set(key(c), Math.min(c.quantity, Math.max(1, Math.trunc(n) || 1))))
  return (
    <section className="flex flex-col gap-2 min-w-0">
      <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{title} <span className="font-normal text-gray-400 dark:text-gray-500">({picked.size})</span></h3>
      {!cards.length && <p className="text-xs text-gray-500 dark:text-gray-400">{empty}</p>}
      <ul className="grid grid-cols-3 gap-2">
        {cards.map(c => {
          const on = picked.has(key(c))
          return (
            <li key={key(c)} className="min-w-0 flex flex-col gap-1">
              <button type="button" onClick={() => toggle(c)} aria-pressed={on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} ${c.name}`}
                className={`relative rounded-lg overflow-hidden aspect-[63/88] bg-white dark:bg-[#161A2E] ${on ? 'ring-2 ring-violet-500' : 'opacity-60 hover:opacity-100'}`}>
                <img src={cardThumb(c.image_url, 120)} alt="" loading="lazy" className="w-full h-full object-contain" />
                {on && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-violet-600 text-white text-xs flex items-center justify-center">✓</span>}
                {c.match && <span className={`absolute bottom-1 left-1 text-[9px] px-1 rounded ${MATCH_STYLE[c.match]}`}>{MATCH_LABEL[c.match]}</span>}
              </button>
              <p className="text-[11px] text-gray-700 truncate dark:text-gray-300" title={c.name}>{c.name} <span className="text-gray-400">{LANG[c.language ?? ""] ?? ''}</span></p>
              {on && c.quantity > 1 && (
                <label className="text-[11px] text-gray-500 flex items-center gap-1 dark:text-gray-400">
                  Qtd
                  <input type="number" min={1} max={c.quantity} value={picked.get(key(c))} onChange={e => setTake(c, Number(e.target.value))}
                    className="w-12 border border-gray-200 rounded px-1 py-0.5 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100" />
                  <span>/ {c.quantity}</span>
                </label>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Montar a proposta para uma pessoa: cartas dela que eu quero × cartas minhas que eu dou
export default function TradeDialog({ person, theirCards, myCards, onClose, onSent }: {
  person: Pick<Person, 'id' | 'name'>; theirCards: TradeCard[]; myCards: TradeCard[]; onClose: () => void; onSent: () => void
}) {
  const pre = (cards: TradeCard[]): Picked => new Map(cards.filter(c => c.match).slice(0, TRADE_CARDS_MAX).map(c => [key(c), 1]))
  const [request, setRequest] = useState(() => pre(theirCards))
  const [offer, setOffer] = useState(() => pre(myCards))
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)
  const latest = useRef({ onClose, sending })
  useEffect(() => { latest.current = { onClose, sending } })

  // Foco no "Fechar" ao abrir (uma vez), Esc fecha, Tab fica dentro e o foco volta ao botão que abriu
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const dialog = closeRef.current?.closest('[role="dialog"]')
    closeRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !latest.current.sending) { e.stopPropagation(); latest.current.onClose(); return }
      if (e.key !== 'Tab' || !dialog) return
      const items = [...dialog.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement>('button, textarea, input')].filter(el => !el.disabled)
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [])

  const chosen = (cards: TradeCard[], picked: Picked) => cards.filter(c => picked.has(key(c))).map(c => ({ ...c, take: picked.get(key(c)) }))

  async function send() {
    setSending(true)
    setError('')
    const { error: err } = await proposeTrade({ receiverId: person.id, offer: chosen(myCards, offer), request: chosen(theirCards, request), message })
    setSending(false)
    if (err) { setError(`Não foi possível enviar. ${err}`); return }
    onSent()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={e => { if (e.target === e.currentTarget && !sending) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="troca-titulo" className="card-por-do-sol rounded-2xl w-full max-w-3xl max-h-[92dvh] overflow-y-auto p-4 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <h2 id="troca-titulo" className="text-lg font-bold text-gray-900 dark:text-gray-100">Propor troca para {person.name ?? 'Usuário'}</h2>
          <button ref={closeRef} type="button" onClick={onClose} disabled={sending} className="ml-auto text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white">Fechar ✕</button>
        </div>
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Toque nas cartas para marcar. A troca é feita pessoalmente; aceitar só registra o combinado. Depois, quando os dois
          clicarem em "Confirmar troca realizada", as cartas saem do Excesso de cada um.
        </p>
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
          <CardPicker title={`Quero de ${person.name ?? 'Usuário'}`} cards={theirCards} picked={request} setPicked={setRequest} empty="O Excesso dessa pessoa está vazio." onLimit={() => setError(`No máximo ${TRADE_CARDS_MAX} cartas de cada lado.`)} />
          <CardPicker title="Eu dou (do meu Excesso)" cards={myCards} picked={offer} setPicked={setOffer} empty="Seu Excesso está vazio. Dá para pedir sem oferecer nada." onLimit={() => setError(`No máximo ${TRADE_CARDS_MAX} cartas de cada lado.`)} />
        </div>
        <label className="flex flex-col gap-1 text-sm text-gray-700 dark:text-gray-300">
          Mensagem (opcional)
          <textarea rows={2} maxLength={TRADE_MESSAGE_MAX} value={message} onChange={e => setMessage(e.target.value)} placeholder="Ex.: podemos trocar na loja sábado?"
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-violet-200 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
        </label>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={sending} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10">Cancelar</button>
          <button type="button" onClick={send} disabled={sending || (!offer.size && !request.size)}
            className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
            {sending ? 'Enviando…' : 'Enviar proposta'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

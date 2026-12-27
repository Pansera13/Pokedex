import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { parsePtcglList, PTCGL_MAX_COPIES, PTCGL_MAX_TEXT } from '../lib/ptcgl'
import { resolveDeckLines, resolveLine, detailsFor } from '../lib/deckImport'
import { createDeckWithCards, deckStats, DECK_SIZE, loadDeckLegality, deckFormats, FORMATS, FORMAT_LABELS } from '../lib/decks'
import DeckFormatBadges from './DeckFormatBadges'
import { cardThumb } from '../lib/images'
import type { ChangeEvent } from 'react'
import type { ImportOption, ResolvedGroup } from '../lib/deckImport.ts'
import type { PtcglError } from '../lib/ptcgl.ts'
import type { CardLegality, Format } from '../lib/deckLegality.ts'

// Linha da revisão: a carta encontrada + o que o usuário mexeu (incluir, quantidade digitada, versão carregando)
type ReviewItem = ResolvedGroup & { included: boolean; quantityText?: string; loading?: boolean }

const FILE_MAX_BYTES = 50_000 // uma lista do PTCGL tem ~2 kB
const NAME_MAX = 80
const INPUT = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-violet-400 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/60'
const SMALL_BTN = 'text-xs px-2 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10'

const STATUS: Record<ReviewItem['status'], { label: string; style: string }> = {
  found: { label: 'Encontrada', style: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' },
  byName: { label: 'Confira', style: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' },
  ambiguous: { label: 'Escolha a versão', style: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' },
  missing: { label: 'Não encontrada', style: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300' },
}

const optionLabel = (o: ImportOption) => `${o.englishName ?? o.name} · ${o.setName ?? ''} ${o.localId ?? ''}`.trim()
const clampQty = (value: unknown) => Math.max(1, Math.min(PTCGL_MAX_COPIES, Math.trunc(Number(value)) || 1))
const formatAverage = (n: number) => String(n).replace('.', ',')

// Uma linha da revisão: imagem, quantidade, carta encontrada, versão, "tentar de novo" e "tirar"
function ReviewRow({ item, busy, onInclude, onQuantityText, onQuantityDone, onOption, onRetry, onRemove }: {
  item: ReviewItem; busy: boolean; onInclude: (item: ReviewItem, on: boolean) => void; onQuantityText: (item: ReviewItem, value: string) => void
  onQuantityDone: (item: ReviewItem) => void; onOption: (item: ReviewItem, index: number) => void; onRetry: (item: ReviewItem) => void; onRemove: (item: ReviewItem) => void
}) {
  const status = STATUS[item.status]
  const label = item.choice?.name ?? item.line.name
  return (
    <li className={`flex gap-3 items-start py-2 border-b border-gray-100 last:border-0 dark:border-white/10 ${item.included ? '' : 'opacity-60'}`}>
      <input type="checkbox" checked={item.included} disabled={busy} onChange={e => onInclude(item, e.target.checked)}
        aria-label={`Incluir ${label} no deck`} className="mt-1 shrink-0" />
      <div className="w-12 shrink-0 aspect-[63/88] rounded bg-white/60 overflow-hidden dark:bg-white/5">
        {item.choice?.image_url && <img src={cardThumb(item.choice.image_url, 48)} alt="" loading="lazy" className="w-full h-full object-contain" />}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-gray-900 truncate dark:text-gray-100">{label}</span>
          <span className={`text-[11px] px-1.5 py-0.5 rounded ${status.style}`}>{status.label}</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
          {item.choice ? `${item.choice.setName ?? ''} · nº ${item.choice.localId ?? '?'}` : item.message}
          <span className="text-gray-400 dark:text-gray-500"> — na lista: “{item.line.raw}”</span>
        </p>
        {item.choice && item.message && <p className="text-[11px] text-amber-700 dark:text-amber-300">{item.message}</p>}
        {item.average != null && (
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Média de {formatAverage(item.average)} cópia(s) por deck{item.included ? '' : ' — fora do deck; marque para incluir'}
          </p>
        )}
        {item.capped && <p className="text-[11px] text-amber-700 dark:text-amber-300">Linhas repetidas somavam mais de {PTCGL_MAX_COPIES}; ficou {PTCGL_MAX_COPIES}.</p>}
        {item.options.length > 1 && (
          <label className="text-xs text-gray-600 dark:text-gray-300 flex items-center gap-1">
            Versão
            <select value={item.optionIndex ?? 0} disabled={busy || item.loading} onChange={e => onOption(item, Number(e.target.value))}
              className="max-w-full text-xs border border-gray-200 rounded px-1 py-0.5 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100">
              {item.options.map((o, i) => <option key={o.id} value={i}>{optionLabel(o)}</option>)}
            </select>
            {item.loading && <span className="text-gray-400 dark:text-gray-500">carregando…</span>}
          </label>
        )}
        {item.retryable && (
          <button type="button" onClick={() => onRetry(item)} disabled={busy || item.loading} className={`${SMALL_BTN} self-start`}>
            {item.loading ? 'Procurando…' : 'Tentar de novo'}
          </button>
        )}
      </div>
      <label className="text-xs text-gray-500 dark:text-gray-400 flex flex-col items-center gap-0.5">
        Qtd
        <input type="number" inputMode="numeric" min={1} max={PTCGL_MAX_COPIES} disabled={busy || !item.included}
          value={item.quantityText ?? String(item.quantity)}
          onChange={e => onQuantityText(item, e.target.value)} onBlur={() => onQuantityDone(item)}
          aria-label={`Quantidade de ${label}`}
          className="w-14 text-sm border border-gray-200 rounded px-1 py-0.5 bg-white text-center dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100" />
      </label>
      <button type="button" onClick={() => onRemove(item)} disabled={busy} aria-label={`Tirar ${label} da importação`} className={SMALL_BTN}>Tirar</button>
    </li>
  )
}

// Importar um deck do Pokémon TCG Live: colar a lista (ou enviar o .txt) → revisar → criar deck novo
export default function DeckImportDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (deckId: string | undefined) => void }) {
  const [step, setStep] = useState('input') // input | resolving | review | saving
  const [name, setName] = useState('Deck importado')
  const [text, setText] = useState('')
  const [skipped, setSkipped] = useState<PtcglError[]>([]) // linhas que não são carta
  const [items, setItems] = useState<ReviewItem[]>([])
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [error, setError] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const alive = useRef(false)
  const searchAbort = useRef<AbortController | null>(null)
  const optionRequest = useRef(new Map<string, number>()) // item → última versão pedida (resposta antiga é ignorada)
  const backdropDown = useRef(false)
  const latest = useRef<{ requestClose: () => void }>({ requestClose: () => {} })

  useEffect(() => {
    alive.current = true // StrictMode monta duas vezes: volta a valer na segunda montagem
    return () => { alive.current = false; searchAbort.current?.abort() }
  }, [])

  // Fechar: durante a gravação não; com revisão aberta, pergunta antes de descartar
  function requestClose() {
    if (step === 'saving') return
    if (step === 'review' && items.length && !confirmClose) { setConfirmClose(true); return }
    searchAbort.current?.abort()
    onClose()
  }
  useEffect(() => { latest.current = { requestClose } })

  // Foco dentro da janela: no início, a cada etapa e quando um botão some; Esc pede para fechar; foco volta a quem abriu
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const dialog = dialogRef.current
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); latest.current.requestClose(); return }
      if (e.key !== 'Tab' || !dialog) return
      const focusable = [...dialog.querySelectorAll<HTMLElement>('button, textarea, input, select, summary')].filter(el => !(el as HTMLButtonElement).disabled)
      if (!focusable.length) { e.preventDefault(); dialog.focus(); return }
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (!dialog.contains(document.activeElement) || document.activeElement === dialog) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [])
  useEffect(() => {
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus()
  }, [step, items.length, confirmClose])

  function readFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!file) return
    if (file.size > FILE_MAX_BYTES) { setError('Arquivo grande demais para uma lista de deck (máx. 50 kB).'); return }
    const reader = new FileReader()
    reader.onload = () => { if (alive.current) { setText(String(reader.result ?? '').slice(0, PTCGL_MAX_TEXT)); setError('') } }
    reader.onerror = () => { if (alive.current) setError('Não foi possível ler o arquivo.') }
    reader.readAsText(file)
  }

  async function pasteFromClipboard() {
    try {
      const pasted = await navigator.clipboard.readText()
      if (!alive.current) return
      if (!pasted.trim()) { setError('A área de transferência está vazia. Copie a lista do deck e tente de novo.'); return }
      setText(pasted.slice(0, PTCGL_MAX_TEXT))
      setError('')
    } catch {
      if (alive.current) setError('O navegador não deixou ler a área de transferência. Clique no campo e cole com Ctrl+V.')
    }
  }

  async function search() {
    const { lines, errors } = parsePtcglList(text)
    setSkipped(errors)
    if (!lines.length) { setError('Nenhuma carta encontrada no texto. Cole a lista exportada pelo Pokémon TCG Live.'); return }
    setError('')
    setStep('resolving')
    setProgress({ done: 0, total: 0 })
    const controller = new AbortController()
    searchAbort.current = controller
    const resolved = await resolveDeckLines(lines, (done, total) => { if (alive.current) setProgress({ done, total }) }, controller.signal)
    if (!alive.current || controller.signal.aborted) return
    setItems(resolved.map(it => ({ ...it, included: it.quantity > 0 }))) // média baixa (0) começa desmarcada
    setStep('review')
  }

  const updateItem = (key: string, patch: Partial<ReviewItem>) => setItems(prev => prev.map(it => (it.key === key ? { ...it, ...patch } : it)))
  const setQuantityText = (item: ReviewItem, value: string) => updateItem(item.key, { quantityText: value })
  const finishQuantity = (item: ReviewItem) => setItems(prev => prev.map(it => (it.key === item.key ? { ...it, quantity: clampQty(it.quantityText ?? it.quantity), quantityText: undefined } : it)))
  const remove = (item: ReviewItem) => setItems(prev => prev.filter(it => it.key !== item.key))
  // Incluir uma carta de média baixa (quantidade 0) começa com 1 cópia
  const include = (item: ReviewItem, on: boolean) => updateItem(item.key, on ? { included: true, quantity: Math.max(1, item.quantity), quantityText: undefined } : { included: false })

  async function chooseOption(item: ReviewItem, index: number) {
    const previousIndex = item.optionIndex ?? 0
    optionRequest.current.set(item.key, index)
    updateItem(item.key, { optionIndex: index, loading: true })
    try {
      const choice = await detailsFor(item.options[index])
      if (!alive.current || optionRequest.current.get(item.key) !== index) return
      updateItem(item.key, { choice, loading: false })
    } catch {
      if (!alive.current || optionRequest.current.get(item.key) !== index) return
      updateItem(item.key, { optionIndex: previousIndex, loading: false })
      setError('Não foi possível carregar essa versão. Tente de novo.')
    }
  }

  async function retry(item: ReviewItem) {
    updateItem(item.key, { loading: true })
    const result = await resolveLine(item.line)
    if (alive.current) updateItem(item.key, { ...result, optionIndex: result.optionIndex ?? 0, loading: false, included: item.included })
  }

  const included = items.filter(it => it.included)
  const ready = included.filter((it): it is ReviewItem & { choice: NonNullable<ReviewItem['choice']> } => !!it.choice)
  const missing = included.length - ready.length
  const leftOut = items.length - included.length
  const quantityOf = (it: ReviewItem) => clampQty(it.quantityText ?? it.quantity)
  const stats = deckStats(ready.map(it => ({ name: it.choice.name ?? '', quantity: quantityOf(it), category: it.choice.category, energy_type: it.choice.energyType })))
  const toCheck = included.filter(it => it.status === 'byName' || it.status === 'ambiguous').length
  const anyLoading = items.some(it => it.loading)

  // Legalidade (Standard / Expanded) das cartas escolhidas, depois que todas foram encontradas
  const deckCards = ready.map(it => ({ id: it.key, name: it.choice.name ?? '', category: it.choice.category, energy_type: it.choice.energyType, tcgdex_id: it.choice.tcgdexId, quantity: quantityOf(it) }))
  const legalityKey = anyLoading ? '' : deckCards.map(c => c.tcgdex_id ?? c.id).sort().join('|')
  const [legality, setLegality] = useState<Map<string, CardLegality | null> | null>(null)
  useEffect(() => {
    setLegality(null)
    if (!legalityKey) return
    let cancelled = false
    loadDeckLegality(deckCards).then(map => { if (!cancelled) setLegality(map) }).catch(() => { if (!cancelled) setLegality(new Map()) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relê quando o conjunto de cartas muda
  }, [legalityKey])
  const formats = legality ? deckFormats(deckCards, legality) : null
  const illegalNames = (f: Format) => formats?.[f].illegal.map(id => deckCards.find(c => c.id === id)?.name).filter(Boolean) ?? []

  async function create() {
    const deckName = name.trim().slice(0, NAME_MAX)
    if (!deckName) { setError('Dê um nome ao deck.'); return }
    setStep('saving')
    setError('')
    const { id, error: err } = await createDeckWithCards(deckName, ready.map(it => ({ prefill: it.choice, quantity: quantityOf(it) })))
    if (!alive.current) return
    if (err) { setError(`Não foi possível criar o deck. ${err}`); setStep('review'); return }
    onCreated(id)
  }

  const busy = step === 'saving'

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onMouseDown={e => { backdropDown.current = e.target === e.currentTarget }}
      onClick={e => { if (e.target === e.currentTarget && backdropDown.current) requestClose() }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="importar-titulo"
        className="card-por-do-sol rounded-2xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 flex flex-col gap-3 outline-none">
        <div className="flex items-center gap-2">
          <h2 id="importar-titulo" className="text-lg font-bold text-gray-900 dark:text-gray-100">Importar deck do Pokémon TCG Live</h2>
          <button type="button" onClick={requestClose} disabled={busy} className="ml-auto text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white">Fechar ✕</button>
        </div>

        {confirmClose && (
          <div role="alertdialog" aria-label="Descartar importação" className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center gap-2 dark:border-amber-500/40 dark:bg-amber-500/10">
            <p className="text-sm text-amber-900 dark:text-amber-200">Descartar a revisão? O deck não será criado.</p>
            <button type="button" onClick={requestClose} className="ml-auto text-sm px-3 py-1 rounded-lg bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600">Descartar</button>
            <button type="button" onClick={() => setConfirmClose(false)} className="text-sm px-3 py-1 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/20">Continuar revisando</button>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm text-gray-700 dark:text-gray-300">
          Nome do deck novo
          <input value={name} maxLength={NAME_MAX} onChange={e => setName(e.target.value)} disabled={busy} className={INPUT} />
        </label>

        {(step === 'input' || step === 'resolving') && (
          <>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Copie a lista no Pokémon TCG Live (“Exportar”) ou no Limitless (“Copy to clipboard”) e cole aqui, ou envie o arquivo .txt.
              Listas com média de cópias (Limitless) são arredondadas; as de média baixa entram desmarcadas.
              Cada carta é procurada na TCGdex e você confere tudo antes de criar o deck.
            </p>
            <textarea rows={10} value={text} maxLength={PTCGL_MAX_TEXT} onChange={e => setText(e.target.value)} disabled={step === 'resolving'}
              placeholder={'Pokémon: 12\n4 Pikachu ex SVI 57\n...\n\nTrainer: 36\n4 Nest Ball SVI 181\n...'}
              aria-label="Lista do deck" className={`${INPUT} font-mono resize-y`} />
            <div className="flex flex-wrap items-center gap-2">
              {typeof navigator.clipboard?.readText === 'function' && (
                <button type="button" onClick={pasteFromClipboard} disabled={step === 'resolving'}
                  className="text-sm px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-white/60 disabled:opacity-50 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">
                  Colar da área de transferência
                </button>
              )}
              <label className="text-sm px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 cursor-pointer hover:bg-white/60 focus-within:ring-2 focus-within:ring-violet-400 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">
                Enviar arquivo .txt
                <input type="file" accept=".txt,text/plain" onChange={readFile} disabled={step === 'resolving'} className="sr-only" />
              </label>
              <button type="button" onClick={search} disabled={!text.trim() || step === 'resolving'}
                className="ml-auto px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
                {step === 'resolving' ? `Procurando… ${progress.done}/${progress.total || '…'}` : 'Procurar cartas'}
              </button>
            </div>
          </>
        )}

        {(step === 'review' || step === 'saving') && (
          <>
            <div className="text-sm text-gray-700 dark:text-gray-300 flex flex-wrap gap-x-4 gap-y-1">
              <span><strong>{stats.total}</strong> cartas{stats.total !== DECK_SIZE && <span className="text-amber-700 dark:text-amber-300"> (o oficial é {DECK_SIZE})</span>}</span>
              {toCheck > 0 && <span className="text-amber-700 dark:text-amber-300">{toCheck} para conferir</span>}
              {missing > 0 && <span className="text-red-600 dark:text-red-400">{missing} não encontrada(s) ficam de fora</span>}
              {leftOut > 0 && <span className="text-gray-500 dark:text-gray-400">{leftOut} desmarcada(s) (média baixa ou tiradas)</span>}
              {stats.overLimit.length > 0 && <span className="text-amber-700 dark:text-amber-300">Mais de 4 cópias: {stats.overLimit.join(', ')}</span>}
            </div>
            {deckCards.length > 0 && !anyLoading && (
              <div className="flex flex-col gap-1 text-xs">
                <DeckFormatBadges formats={formats} />
                {FORMATS.map(f => illegalNames(f).length > 0 && (
                  <span key={f} className="text-red-600 dark:text-red-400">Fora do {FORMAT_LABELS[f]}: {illegalNames(f).join(', ')}</span>
                ))}
              </div>
            )}
            <ul className="flex flex-col">
              {items.map(it => (
                <ReviewRow key={it.key} item={it} busy={busy} onInclude={include} onQuantityText={setQuantityText} onQuantityDone={finishQuantity}
                  onOption={chooseOption} onRetry={retry} onRemove={remove} />
              ))}
            </ul>
            {skipped.length > 0 && (
              <details className="text-xs text-gray-600 dark:text-gray-400">
                <summary className="cursor-pointer">{skipped.length} linha(s) ignorada(s)</summary>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {skipped.map(s => <li key={s.lineNo}>Linha {s.lineNo}: “{s.raw}” — {s.reason}</li>)}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { setStep('input'); setItems([]); setConfirmClose(false) }} disabled={busy}
                className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10">Voltar e editar a lista</button>
              <button type="button" onClick={create} disabled={busy || anyLoading || !ready.length}
                className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
                {busy ? 'Criando…' : `Criar deck com ${stats.total} cartas`}
              </button>
            </div>
          </>
        )}

        <p className="sr-only" aria-live="polite">{step === 'resolving' ? `Procurando cartas: ${progress.done} de ${progress.total}` : step === 'review' ? `${items.length} carta(s) para revisar` : ''}</p>
        <p role="alert" className={error ? 'text-sm text-red-500 dark:text-red-400' : 'sr-only'}>{error}</p>
      </div>
    </div>,
    document.body
  )
}

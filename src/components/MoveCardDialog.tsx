import { useEffect, useRef, useState } from 'react'
import { loadOwnerPages, moveCard } from '../lib/ficharios'
import type { MoveResult, OwnerPage } from '../lib/ficharios.ts'
import type { MoveDestination } from '../hooks/useMoveDestinations.ts'
import type { Slot } from '../types/binder.ts'

const isFree = (s: Slot | null) => !!s && !s.occupied && !s.image_url
const cellLabel = (fi: number, idx: number, cols: number, s: Slot) =>
  `Folha ${fi + 1}, linha ${Math.floor(idx / cols) + 1}, coluna ${(idx % cols) + 1}${s.reserved ? `, reservado para ${s.reserved.name}` : ''}`

// "Mover para…": escolhe o destino (fichário ou Excesso) e, num fichário, o espaço livre no mapa das folhas
// (sem escolher, vai na reserva da própria carta ou no primeiro espaço livre)
export default function MoveCardDialog({ userId, sourceFichario, sourcePageId, sourceIdx, slot, destinations, destError, initialKey, onMoved, onClose }: {
  userId: string; sourceFichario: { id: string }; sourcePageId: string; sourceIdx: number; slot: Slot // o espaço com a carta que vai sair
  destinations: MoveDestination[] | null; destError: string; initialKey?: string | null
  onMoved: (result: Exclude<MoveResult, { error: string }> & { label: string }) => void; onClose: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [destKey, setDestKey] = useState<string | null>(initialKey ?? null)
  const [pages, setPages] = useState<OwnerPage[] | null>(null)
  const [pagesError, setPagesError] = useState('')
  const [choice, setChoice] = useState<{ pageId: string; slot: number; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef(onClose)
  const busyRef = useRef(busy)
  useEffect(() => { closeRef.current = onClose; busyRef.current = busy })

  const dest = destinations?.find(d => d.key === destKey) ?? null
  const destFicharioId = dest && !dest.isExcess ? dest.ficharioId : null

  useEffect(() => {
    setPages(null)
    setPagesError('')
    setChoice(null)
    if (!destFicharioId) return
    let cancelled = false
    loadOwnerPages(destFicharioId)
      .then(data => { if (!cancelled) setPages(data) })
      .catch(err => { if (!cancelled) setPagesError(`Não foi possível ler o fichário. ${err?.message ?? ''}`.trim()) })
    return () => { cancelled = true }
  }, [destFicharioId])

  // Foco no 1º controle, Esc fecha, Tab preso no modal; devolve o foco a quem abriu
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    boxRef.current?.querySelector<HTMLElement>('select, button')?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); if (!busyRef.current) closeRef.current(); return }
      if (e.key !== 'Tab') return
      const items = [...(boxRef.current?.querySelectorAll<HTMLElement>('select:not([disabled]), button:not([disabled])') ?? [])]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [])

  async function handleMove() {
    if (!dest || busy) return
    setBusy(true)
    setError('')
    const result = await moveCard(userId, {
      sourceFicharioId: sourceFichario.id, sourcePageId, sourceIdx, expected: slot,
      target: dest.target, choice: choice ? { pageId: choice.pageId, slot: choice.slot } : null,
    })
    if (result.error !== undefined) { setError(result.error); setBusy(false); return }
    onMoved({ ...result, label: dest.label })
  }

  const cols = dest?.cols ?? 3
  const name = slot.notes || slot.collection || 'Carta'
  const fromExcessCopies = (slot.quantity ?? 1) > 1

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="move-title" className="card-por-do-sol rounded-2xl w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-3">
          {slot.image_url && <img src={slot.image_url} alt="" className="w-10 aspect-[63/88] object-contain rounded shrink-0" />}
          <div className="min-w-0">
            <h2 id="move-title" className="text-lg font-bold text-gray-900 dark:text-gray-100">Mover para…</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 truncate">{name}{fromExcessCopies && ` · vai 1 cópia (fica ×${(slot.quantity ?? 1) - 1})`}</p>
          </div>
        </div>

        <label className="flex flex-col gap-1 text-sm text-gray-600 dark:text-gray-300">
          Destino
          <select
            value={destKey ?? ''} onChange={e => setDestKey(e.target.value || null)} disabled={busy || !destinations}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100"
          >
            <option value="">{destinations ? 'Escolha o fichário' : 'Carregando…'}</option>
            {destinations?.map(d => <option key={d.key} value={d.key}>{d.isExcess ? 'Excesso' : `Fichário: ${d.label}`}</option>)}
          </select>
        </label>
        {destError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{destError}</p>}
        {destinations?.length === 0 && <p className="text-sm text-gray-500 dark:text-gray-400">Você não tem outro fichário para onde mover.</p>}

        {dest?.isExcess && (
          <p className="text-sm rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2 text-gray-700 dark:text-gray-200">
            Se a mesma carta (no mesmo idioma) já estiver no Excesso, soma na quantidade; senão ocupa o primeiro espaço livre.
          </p>
        )}

        {destFicharioId && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span aria-live="polite" className="text-gray-700 dark:text-gray-200">
                Espaço: <strong>{choice ? choice.label : 'automático (reserva da carta ou 1º livre)'}</strong>
              </span>
              {choice && <button type="button" onClick={() => setChoice(null)} className="text-xs text-violet-600 underline dark:text-violet-400">usar automático</button>}
            </div>
            {pagesError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{pagesError}</p>}
            {!pages && !pagesError && <p className="text-sm text-gray-500 dark:text-gray-400">Lendo as folhas…</p>}
            {pages?.length === 0 && <p className="text-sm text-gray-500 dark:text-gray-400">Fichário sem folhas: uma folha nova será criada.</p>}
            {pages && pages.length > 0 && (
              <div className="max-h-72 overflow-y-auto flex flex-col gap-3 pr-1">
                {pages.map((pg, fi) => (
                  <div key={pg.id}>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-1">Folha {fi + 1}</p>
                    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1.75rem)` }}>
                      {pg.slots.map((s, idx) => {
                        if (s === null) return null
                        const span = { gridColumn: `span ${s.colspan || 1}`, gridRow: `span ${s.rowspan || 1}` }
                        if (!isFree(s)) {
                          return <span key={idx} style={span} aria-hidden="true" className="h-10 rounded bg-gray-300/70 dark:bg-white/15" />
                        }
                        const selected = choice?.pageId === pg.id && choice?.slot === idx
                        const label = cellLabel(fi, idx, cols, s)
                        return (
                          <button
                            key={idx} type="button" style={span} disabled={busy} aria-pressed={selected} aria-label={`${label}, livre`} title={label}
                            onClick={() => setChoice({ pageId: pg.id, slot: idx, label: `folha ${fi + 1}, linha ${Math.floor(idx / cols) + 1}, coluna ${(idx % cols) + 1}` })}
                            className={`h-10 rounded border-2 ${selected ? 'border-violet-600 bg-violet-200 dark:bg-violet-500/40'
                              : s.reserved ? 'border-dashed border-violet-300 bg-violet-50 hover:bg-violet-100 dark:border-violet-400/40 dark:bg-violet-500/10'
                              : 'border-dashed border-gray-300 bg-white hover:bg-violet-50 dark:border-white/20 dark:bg-white/5'}`}
                          />
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Cinza = ocupado · tracejado = livre · roxo tracejado = reservado pelo modelo</p>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button
            type="button" onClick={handleMove} disabled={!dest || busy}
            className="flex-1 py-2.5 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          >
            {busy ? 'Movendo…' : 'Mover'}
          </button>
          <button
            type="button" onClick={onClose} disabled={busy}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

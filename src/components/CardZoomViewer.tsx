import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'

const MIN_SCALE = 1
const MAX_SCALE = 6
const STEP = 1.4 // cada clique em +/− multiplica ou divide o zoom por este fator

type Point = { x: number; y: number }
type Gesture =
  | { type: 'pinch'; startDist: number; startScale: number }
  | { type: 'pan'; startX: number; startY: number; startOffset: Point }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// Para o zoom ficar nítido, imagens da TCGdex sempre na versão em alta
const highRes = (url: string) => url?.includes('assets.tcgdex.net') ? url.replace(/\/low\.webp$/, '/high.webp') : url

// Visualizador em tela cheia para ver a carta de perto:
// botões +/−, rodinha do mouse, pinça com dois dedos, arrastar para mover, duplo clique para ajustar.
// onPrev/onNext (opcionais): botões ◀ ▶ e setas do teclado para trocar de carta; position: ex. "3 de 24"
export default function CardZoomViewer({ src, alt = 'Carta', onClose, onPrev, onNext, position }: {
  src: string; alt?: string; onClose: () => void; onPrev?: (() => void) | null; onNext?: (() => void) | null; position?: string
}) {
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false) // sem animação enquanto o dedo/mouse move a carta
  const pointers = useRef(new Map<number, Point>()) // pointerId → {x, y}
  const gesture = useRef<Gesture | null>(null) // { type: 'pan' | 'pinch', ... }
  const closeRef = useRef<HTMLButtonElement>(null)
  const nav = useRef({ onPrev, onNext })
  useEffect(() => { nav.current = { onPrev, onNext } })

  // Carta nova: volta ao tamanho normal
  useEffect(() => { setScale(1); setOffset({ x: 0, y: 0 }) }, [src])

  const zoomBy = (factor: number) => setScale(prev => {
    const s = clamp(prev * factor, MIN_SCALE, MAX_SCALE)
    if (s === MIN_SCALE) setOffset({ x: 0, y: 0 })
    return s
  })

  // Esc fecha, +/− ampliam; foco no botão de fechar e devolução do foco ao sair
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      else if (e.key === '+' || e.key === '=') zoomBy(STEP)
      else if (e.key === '-') zoomBy(1 / STEP)
      else if (e.key === 'ArrowLeft' && nav.current.onPrev) { e.preventDefault(); nav.current.onPrev() }
      else if (e.key === 'ArrowRight' && nav.current.onNext) { e.preventDefault(); nav.current.onNext() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [onClose])

  function applyScale(next: number) {
    const s = clamp(next, MIN_SCALE, MAX_SCALE)
    setScale(s)
    if (s === MIN_SCALE) setOffset({ x: 0, y: 0 }) // ao voltar ao tamanho normal, recentraliza
  }
  const reset = () => { setScale(1); setOffset({ x: 0, y: 0 }) }

  function onWheel(e: WheelEvent<HTMLElement>) {
    zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)
  }

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setDragging(true)
    const pts = [...pointers.current.values()]
    if (pts.length === 2) {
      gesture.current = { type: 'pinch', startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), startScale: scale }
    } else if (pts.length === 1) {
      gesture.current = { type: 'pan', startX: e.clientX, startY: e.clientY, startOffset: offset }
    }
  }

  function onPointerMove(e: PointerEvent<HTMLElement>) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    if (g.type === 'pinch') {
      const pts = [...pointers.current.values()]
      if (pts.length < 2) return
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      applyScale(g.startScale * (dist / g.startDist))
    } else if (g.type === 'pan' && scale > MIN_SCALE) {
      setOffset({ x: g.startOffset.x + (e.clientX - g.startX), y: g.startOffset.y + (e.clientY - g.startY) })
    }
  }

  function onPointerUp(e: PointerEvent<HTMLElement>) {
    pointers.current.delete(e.pointerId)
    const rest = [...pointers.current.values()]
    // Ao soltar um dos dedos da pinça, continua arrastando com o que ficou
    gesture.current = rest.length === 1
      ? { type: 'pan', startX: rest[0].x, startY: rest[0].y, startOffset: offset }
      : null
    if (!rest.length) setDragging(false)
  }

  const btn = 'w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white text-xl font-bold flex items-center justify-center disabled:opacity-40 transition-colors'

  return (
    <div
      role="dialog" aria-modal="true" aria-label="Ver carta de perto"
      className="fixed inset-0 z-[60] bg-black/85 flex flex-col"
    >
      <div className="shrink-0 flex items-center justify-end gap-2 p-3">
        <span className="mr-auto text-sm text-white/70 pl-1" aria-live="polite">{position ? `${position} · ` : ''}{Math.round(scale * 100)}%</span>
        <button type="button" className={btn} onClick={() => zoomBy(1 / STEP)} disabled={scale <= MIN_SCALE} aria-label="Afastar">−</button>
        <button type="button" className={btn} onClick={() => zoomBy(STEP)} disabled={scale >= MAX_SCALE} aria-label="Aproximar">+</button>
        <button type="button" className="h-10 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold" onClick={reset}>Ajustar</button>
        <button ref={closeRef} type="button" className={btn} onClick={onClose} aria-label="Fechar">✕</button>
      </div>

      <div className="relative flex-1 min-h-0 flex">
      <div
        className="flex-1 min-h-0 overflow-hidden flex items-center justify-center touch-none select-none"
        style={{ cursor: scale > MIN_SCALE ? 'grab' : 'zoom-in' }}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => (scale > MIN_SCALE ? reset() : applyScale(2.5))}
      >
        <img
          src={highRes(src)}
          alt={alt}
          draggable={false}
          className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transition: dragging ? 'none' : 'transform 120ms ease-out' }}
        />
      </div>
      {onPrev && (
        <button type="button" onClick={onPrev} aria-label="Carta anterior"
          className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/50 hover:bg-black/70 text-white text-2xl flex items-center justify-center shadow-lg">‹</button>
      )}
      {onNext && (
        <button type="button" onClick={onNext} aria-label="Próxima carta"
          className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/50 hover:bg-black/70 text-white text-2xl flex items-center justify-center shadow-lg">›</button>
      )}
      </div>

      <p className="shrink-0 text-center text-xs text-white/60 p-3">
        {onPrev || onNext ? '‹ › ou setas do teclado para trocar de carta · ' : ''}Rodinha do mouse ou dois dedos para aproximar · arraste para mover · duplo clique para ajustar
      </p>
    </div>
  )
}

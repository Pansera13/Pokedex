// Visual de fichário real: capa, duas folhas (esquerda/direita) e espiral no meio.
// As medidas abaixo são usadas pelas telas para calcular quanto espaço sobra para as cartas.
import type { CSSProperties, ReactNode } from 'react'

export const COVER_PAD = 12
export const PAGE_PAD = 12
export const SPINE_W = 28
export const LABEL_H = 18
export const binderChromeH = (withLabels: boolean): number => (COVER_PAD + PAGE_PAD) * 2 + (withLabels ? LABEL_H : 0)
export const binderChromeW = (pages: number): number => COVER_PAD * 2 + PAGE_PAD * 2 * pages + (pages > 1 ? SPINE_W : 0)

// Área útil de um elemento (sem o padding), igual ao contentRect do ResizeObserver
export function contentBox(el: HTMLElement): { w: number; h: number } {
  const style = getComputedStyle(el)
  return {
    w: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    h: el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  }
}

const RINGS = 4

function Spine() {
  return (
    <div className="shrink-0 self-stretch flex flex-col justify-around items-center" style={{ width: SPINE_W }}>
      {Array.from({ length: RINGS }).map((_, i) => (
        <span
          key={i}
          className="block w-5 h-2.5 rounded-full"
          style={{ background: 'linear-gradient(to bottom, #F3F4F6, #9CA3AF 55%, #6B7280)', boxShadow: '0 1px 2px rgb(0 0 0 / 0.5)' }}
        />
      ))}
    </div>
  )
}

export function BinderPage({ children, label, actions, side = 'single' }: {
  children?: ReactNode; label?: ReactNode; actions?: ReactNode; side?: 'left' | 'right' | 'single'
}) {
  const radius = side === 'left' ? 'rounded-l-lg rounded-r-sm' : side === 'right' ? 'rounded-r-lg rounded-l-sm' : 'rounded-lg'
  return (
    <div className="flex flex-col">
      <div className={`folha-fichario ${radius}`} style={{ padding: PAGE_PAD }}>
        {children}
      </div>
      {(label || actions) && (
        <div className="flex items-center justify-center gap-2 text-[11px] text-white/70" style={{ height: LABEL_H }}>
          {label && <span>{label}</span>}
          {actions}
        </div>
      )}
    </div>
  )
}

// Recebe uma ou duas páginas já montadas. Só com `left`, desenha a folha única (celular).
export default function Binder({ left, right }: { left: ReactNode; right?: ReactNode }) {
  const twoPages = right !== undefined
  return (
    <div className="capa-fichario rounded-2xl inline-flex items-start" style={{ padding: COVER_PAD }}>
      {left}
      {twoPages && <Spine />}
      {twoPages && right}
    </div>
  )
}

// Bolso vazio, para completar a grade quando a página não está cheia.
export function EmptyPocket({ style }: { style?: CSSProperties }) {
  return <div className="bolso-fichario rounded-lg" style={style} />
}

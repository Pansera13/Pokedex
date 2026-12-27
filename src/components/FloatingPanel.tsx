import { useLayoutEffect, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'

const GAP = 4
const MARGIN = 8

// Menu que abre por cima de tudo: vai para o <body> (fora de cabeçalhos com vidro/backdrop-blur, que prendem
// o z-index) e fica preso ao botão com position fixed. Abre para cima se não couber embaixo.
// Use em todo botão que abre mais opções. panelRef: para o "clicar fora" do chamador considerar o painel.
export default function FloatingPanel({ anchorRef, panelRef, open, align = 'right', id, className = '', children }: {
  anchorRef: RefObject<HTMLElement | null>; panelRef?: RefObject<HTMLDivElement | null>; open: boolean
  align?: 'right' | 'left'; id?: string; className?: string; children?: ReactNode
}) {
  const [pos, setPos] = useState<{ top: number; right?: number; left?: number } | null>(null)

  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    function place() {
      const anchor = anchorRef.current?.getBoundingClientRect()
      if (!anchor) return
      const height = panelRef?.current?.offsetHeight ?? 0
      const below = anchor.bottom + GAP
      const top = below + height > window.innerHeight - MARGIN && anchor.top - GAP - height > MARGIN
        ? anchor.top - GAP - height
        : below
      setPos(align === 'right'
        ? { top, right: Math.max(MARGIN, window.innerWidth - anchor.right) }
        : { top, left: Math.max(MARGIN, anchor.left) })
    }
    place()
    const frame = requestAnimationFrame(place) // 2ª medida, já com a altura real do painel
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true) // true: rolagem de qualquer contêiner
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, align, anchorRef, panelRef])

  if (!open) return null
  return createPortal(
    <div
      ref={panelRef} id={id}
      style={{ position: 'fixed', ...(pos ?? { top: -9999, left: -9999 }), maxWidth: `calc(100vw - ${MARGIN * 2}px)` }}
      className={`z-[60] ${className}`}
    >
      {children}
    </div>,
    document.body,
  )
}

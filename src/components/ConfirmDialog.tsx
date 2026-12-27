import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

// Confirmação dentro do app. Substitui window.confirm, que alguns navegadores
// bloqueiam ou cancelam sozinhos (aí a ação nunca acontecia).
export default function ConfirmDialog({ open, title, message, confirmLabel = 'Confirmar', busyLabel = 'Salvando…', danger = false, busy = false, error = '', onConfirm, onCancel }: {
  open: boolean; title: ReactNode; message?: ReactNode; confirmLabel?: ReactNode; busyLabel?: ReactNode; danger?: boolean
  busy?: boolean; error?: string; onConfirm: () => unknown; onCancel: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Foco inicial (em "Cancelar" quando a ação é destrutiva) e devolução ao botão que abriu
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    ;(danger ? cancelRef : confirmRef).current?.focus()
    return () => previous?.focus?.()
  }, [open, danger])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (!busy) onCancel()
        return
      }
      // Mantém o Tab dentro do modal
      if (e.key === 'Tab') {
        const buttons = [...(boxRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])]
        if (!buttons.length) return
        const first = buttons[0]
        const last = buttons[buttons.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, busy, onCancel])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={e => { if (e.target === e.currentTarget && !busy) onCancel() }}
    >
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="card-por-do-sol rounded-2xl w-full max-w-sm p-6 flex flex-col gap-4">
        <h2 id="confirm-title" className="text-lg font-bold text-gray-900 dark:text-gray-100">{title}</h2>
        {message && <p className="text-sm text-gray-600 dark:text-gray-300">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{error}</p>}
        <div className="flex gap-3 pt-1">
          <button
            ref={confirmRef} type="button" onClick={() => { if (!busy) onConfirm() }} disabled={busy}
            className={`flex-1 py-2.5 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 ${danger
              ? 'bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600'
              : 'bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600'}`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
          <button
            ref={cancelRef} type="button" onClick={onCancel} disabled={busy}
            className="flex-1 py-2.5 border border-gray-200 text-gray-600 font-semibold rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../contexts/AuthContext'
import { loadInventory, INVENTORY_COLUMNS, deckAsPtcgl } from '../lib/inventory'
import { toCsv } from '../lib/exportCsv'
import FloatingPanel from './FloatingPanel'
import type { InventoryKind } from '../lib/inventory.ts'

const NOTICE_MS = 5000
const ITEM = 'w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-violet-50 focus:bg-violet-50 outline-none dark:text-gray-200 dark:hover:bg-white/10 dark:focus:bg-white/10'

const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// "Minha coleção" → "minha-colecao-2026-12-18" (data local, não a de Londres)
function fileBase(title: string | null | undefined): string {
  const slug = String(title ?? 'exportacao').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60) || 'exportacao'
  return `${slug}-${localDate()}`
}

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Erros nossos (Error sem código) aparecem; os do banco/rede viram uma mensagem simples
const friendly = (err: unknown) => (err instanceof Error && !('code' in err) && !(err instanceof TypeError) ? err.message : 'Verifique a conexão e tente de novo.')

// Copia no mesmo clique (Safari/iOS exigem): o texto entra como promessa no ClipboardItem
async function copyText(textPromise: Promise<string>): Promise<void> {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    await navigator.clipboard.write([new window.ClipboardItem({ 'text/plain': textPromise.then(t => new Blob([t], { type: 'text/plain' })) })])
    return
  }
  if (!navigator.clipboard?.writeText) throw new Error('clipboard')
  await navigator.clipboard.writeText(await textPromise)
}

// Botão "Exportar": planilha CSV, PDF (página de impressão) e, no deck, a lista do Pokémon TCG Live.
// kind: 'colecao' | 'fichario' | 'deck'; id: fichário ou deck; title: nome para o arquivo
export default function ExportMenu({ kind, id = null, title }: { kind: InventoryKind; id?: string | null; title: string }) {
  const { session } = useAuth()
  const userId = session?.user?.id
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null) // o painel fica no <body> (FloatingPanel), fora do boxRef
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const panelId = useId()
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  function close({ refocus = false } = {}) {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }

  // Fecha ao clicar fora, ao sair com o Tab ou com Esc (devolvendo o foco ao botão)
  useEffect(() => {
    if (!open) return
    const inside = (target: EventTarget | null) => boxRef.current?.contains(target as Node) || panelRef.current?.contains(target as Node)
    const onDown = (e: MouseEvent) => { if (!inside(e.target)) close() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close({ refocus: true }) } }
    const onFocus = (e: FocusEvent) => { if (!inside(e.target)) close() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open])

  function flash(msg: string) {
    clearTimeout(noticeTimer.current)
    setNotice(msg)
    noticeTimer.current = setTimeout(() => setNotice(''), NOTICE_MS)
  }

  async function run(action: () => Promise<void>) {
    close({ refocus: true })
    setBusy(true)
    try { await action() } catch (err) { flash(`Não foi possível exportar. ${friendly(err)}`) } finally { setBusy(false) }
  }

  const exportCsv = () => run(async () => {
    if (!userId) throw new Error('Entre na sua conta para exportar.')
    const { title: t, rows } = await loadInventory(kind, id ?? undefined, userId)
    download(`${fileBase(t ?? title)}.csv`, toCsv(INVENTORY_COLUMNS, rows), 'text/csv;charset=utf-8')
    flash(`Planilha com ${rows.length} linha(s) baixada.`)
  })

  const openPrint = () => {
    close({ refocus: true })
    window.open(`/imprimir/${kind}${id ? `/${encodeURIComponent(id)}` : ''}`, '_blank', 'noopener')
  }

  const incompleteNote = (n: number) => (n ? ` ${n} carta(s) saíram sem sigla ou nome em inglês; confira no PTCGL.` : '')

  const copyPtcgl = () => run(async () => {
    const result = deckAsPtcgl(id as string) // começa já, dentro do clique
    try {
      await copyText(result.then(r => r.text))
      flash(`Lista copiada. No Pokémon TCG Live, use “Importar” e cole.${incompleteNote((await result).incomplete)}`)
    } catch (err) {
      const { text, incomplete } = await result // o navegador não deixou copiar: baixa o arquivo
      if ((err as Error)?.message !== 'clipboard' && !(err instanceof DOMException) && !(err instanceof TypeError)) throw err
      download(`${fileBase(title)}-ptcgl.txt`, text, 'text/plain;charset=utf-8')
      flash(`O navegador não deixou copiar; a lista foi baixada como .txt.${incompleteNote(incomplete)}`)
    }
  })

  const downloadPtcgl = () => run(async () => {
    const { text, incomplete } = await deckAsPtcgl(id as string)
    download(`${fileBase(title)}-ptcgl.txt`, text, 'text/plain;charset=utf-8')
    flash(`Lista do Pokémon TCG Live baixada.${incompleteNote(incomplete)}`)
  })

  return (
    <div ref={boxRef} className="relative">
      <button ref={buttonRef} type="button" onClick={() => { if (!busy) setOpen(o => !o) }} aria-disabled={busy || !userId}
        aria-expanded={open} aria-controls={panelId}
        className={`text-sm px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-white/60 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10 ${busy ? 'opacity-60 cursor-wait' : ''}`}>
        {busy ? 'Gerando…' : 'Exportar ▾'}
      </button>
      <FloatingPanel anchorRef={buttonRef} panelRef={panelRef} open={open} id={panelId}
        className="w-64 rounded-xl bg-white shadow-lg border border-gray-100 py-1 dark:bg-[#161A2E] dark:border-white/10">
          <button type="button" onClick={exportCsv} className={ITEM}>Planilha (CSV)</button>
          <button type="button" onClick={openPrint} className={ITEM}>PDF para inventário ou seguro</button>
          {kind === 'deck' && (
            <>
              <button type="button" onClick={copyPtcgl} className={ITEM}>Copiar lista do Pokémon TCG Live</button>
              <button type="button" onClick={downloadPtcgl} className={ITEM}>Baixar lista do Pokémon TCG Live (.txt)</button>
            </>
          )}
      </FloatingPanel>
      {createPortal(
        <p role="status" aria-live="polite"
          className={notice ? 'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-xl bg-gray-900 text-white text-sm shadow-lg dark:bg-white dark:text-gray-900' : 'sr-only'}>
          {notice}
        </p>,
        document.body
      )}
    </div>
  )
}

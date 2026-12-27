import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadBinderPages } from '../lib/binderPages'
import { duplicateWithFormat, MAX_COLS, MAX_NAME, MAX_ROWS } from '../lib/binderDuplicate'
import { reformatPages } from '../lib/binderReformat'
import type { RemovedCard } from '../lib/binderReformat.ts'
import type { Page } from '../types/binder.ts'
import type { Mode } from '../hooks/useMode.ts'

type SourceBinder = { id: string; name: string; user_id: string; cols: number; rows: number }
// Só fichário comum chega aqui (não a Pokédex): toda folha tem position
const readPages = async (fichario: SourceBinder, userId: string) => ((await loadBinderPages(fichario, userId)) ?? []) as Page[]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const inRange = (v: number, max: number) => Number.isInteger(v) && v >= 1 && v <= max
const MAX_LISTED = 8
const removedKey = (list: RemovedCard[]) => list.map(x => `${x.page}-${x.row}-${x.col}-${x.name}`).join('|')

// "Duplicar com outro formato": pede colunas × linhas e nome, mostra a prévia (cartas movidas e
// cartas de mesclas que não cabem, que não vão para a cópia) e cria o fichário novo
export default function DuplicateFormatDialog({ fichario, userId, mode, displayName, onClose }: {
  fichario: SourceBinder; userId: string; mode: Mode; displayName: string; onClose: () => void
}) {
  const navigate = useNavigate()
  const boxRef = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(String(fichario.cols ?? 3))
  const [rows, setRows] = useState(String(fichario.rows ?? 3))
  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [pages, setPages] = useState<Page[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Lidos pelo Esc sem refazer o efeito (onClose do pai muda a cada render)
  const closeRef = useRef(onClose)
  const busyRef = useRef(busy)
  useEffect(() => { closeRef.current = onClose; busyRef.current = busy })

  const c = Number(cols)
  const r = Number(rows)
  const valid = inRange(c, MAX_COLS) && inRange(r, MAX_ROWS)
  const sameFormat = c === fichario.cols && r === fichario.rows
  const format = ` (${valid ? `${c}×${r}` : '?'})`
  const suggestedName = `${displayName.slice(0, MAX_NAME - format.length)}${format}`
  const finalName = nameTouched ? name : suggestedName

  useEffect(() => {
    let cancelled = false
    readPages(fichario, userId)
      .then(data => { if (!cancelled) setPages(data) })
      .catch(err => { if (!cancelled) setLoadError(`Não foi possível ler o fichário. ${err?.message ?? ''}`.trim()) })
    return () => { cancelled = true }
  }, [fichario, userId])

  // Foco no 1º campo, Esc fecha, Tab preso no modal; devolve o foco a quem abriu
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    boxRef.current?.querySelector<HTMLInputElement>('input')?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); if (!busyRef.current) closeRef.current(); return }
      if (e.key !== 'Tab') return
      const items = [...(boxRef.current?.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled])') ?? [])]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [])

  const preview = useMemo(
    () => (pages && valid ? reformatPages({ pages, oldCols: fichario.cols ?? 3, cols: c, rows: r }) : null),
    [pages, valid, c, r, fichario.cols],
  )

  async function handleCreate() {
    if (!preview || busy) return
    setBusy(true)
    setError('')
    // Relê na hora: se o fichário mudou desde a prévia e muda o que será apagado, mostra de novo antes de criar
    let fresh: Page[]
    try {
      fresh = await readPages(fichario, userId)
    } catch (err) {
      setError(`Não foi possível ler o fichário. ${(err as Error)?.message ?? ''}`.trim())
      setBusy(false)
      return
    }
    const freshRemoved = reformatPages({ pages: fresh, oldCols: fichario.cols ?? 3, cols: c, rows: r }).removed
    if (removedKey(freshRemoved) !== removedKey(preview.removed)) {
      setPages(fresh)
      setError('O fichário mudou enquanto a janela estava aberta. Confira a prévia e confirme de novo.')
      setBusy(false)
      return
    }
    const result = await duplicateWithFormat(fichario, userId, { name: finalName, cols: c, rows: r, sourcePages: fresh })
    if (result.error) { setError(result.error); setBusy(false); return }
    onClose()
    navigate(`/ficharios/${result.id}?mode=${mode}`)
  }

  const numberField = (label: string, value: string, setValue: (v: string) => void, max: number) => (
    <label className="flex-1 text-sm text-gray-600 dark:text-gray-300">
      {label} (1–{max})
      <input
        type="number" inputMode="numeric" min={1} max={max} value={value}
        onChange={e => setValue(e.target.value)} disabled={busy}
        className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100"
      />
    </label>
  )

  let summary
  if (loadError) summary = <p className="text-red-500 dark:text-red-400">{loadError}</p>
  else if (!valid) summary = <p>Colunas de 1 a {MAX_COLS} e linhas de 1 a {MAX_ROWS}.</p>
  else if (!preview) summary = <p>Lendo o fichário…</p>
  else summary = (
    <>
      <p>
        {plural(preview.pages.length, 'folha', 'folhas')} de {c}×{r}.{' '}
        {preview.moved ? `${plural(preview.moved, 'carta muda', 'cartas mudam')} de lugar (a posição não existe mais).` : 'As cartas ficam na mesma posição.'}
      </p>
      {sameFormat && <p className="text-gray-500 dark:text-gray-400">É o mesmo formato: a cópia sai igual.</p>}
    </>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="dup-title" className="card-por-do-sol rounded-2xl w-full max-w-md p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div>
          <h2 id="dup-title" className="text-lg font-bold text-gray-900 dark:text-gray-100">Duplicar com outro formato</h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">Cria uma cópia privada. O original ({fichario.cols}×{fichario.rows}) não muda.</p>
        </div>

        <div className="flex gap-3">
          {numberField('Colunas', cols, setCols, MAX_COLS)}
          {numberField('Linhas', rows, setRows, MAX_ROWS)}
        </div>
        <label className="text-sm text-gray-600 dark:text-gray-300">
          Nome do fichário novo
          <input
            value={finalName} maxLength={100} disabled={busy}
            onChange={e => { setNameTouched(true); setName(e.target.value) }}
            className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100"
          />
        </label>

        <div aria-live="polite" className="text-sm rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2 text-gray-700 dark:text-gray-200 space-y-1">{summary}</div>

        {preview && preview.removed.length > 0 && (
          <div className="text-sm rounded-xl bg-amber-50 text-amber-800 px-3 py-2 dark:bg-amber-500/10 dark:text-amber-300">
            <p className="font-semibold">
              {plural(preview.removed.length, 'espaço mesclado não cabe', 'espaços mesclados não cabem')} no formato novo. A mescla é desfeita e{' '}
              {preview.removed.length === 1 ? 'a carta dele será apagada' : 'as cartas deles serão apagadas'} da cópia (o original continua com elas):
            </p>
            <ul className="mt-1 list-disc pl-5">
              {preview.removed.slice(0, MAX_LISTED).map(x => (
                <li key={`${x.page}-${x.row}-${x.col}`}>{x.name} <span className="opacity-70">(folha {x.page}, linha {x.row}, coluna {x.col})</span></li>
              ))}
              {preview.removed.length > MAX_LISTED && <li>e mais {preview.removed.length - MAX_LISTED}</li>}
            </ul>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button
            type="button" onClick={handleCreate} disabled={!preview || busy || !finalName.trim()}
            className="flex-1 py-2.5 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          >
            {busy ? 'Criando… (não feche a página)' : preview?.removed.length ? 'Criar cópia sem essas cartas' : 'Criar cópia'}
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

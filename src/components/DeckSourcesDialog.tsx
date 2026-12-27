import { useEffect, useRef, useState } from 'react'
import { availableCopies, sourceSelected } from '../lib/deckCollection'
import type { CardGroup, SourceItem, SourcePreference } from '../lib/deckCollection.ts'
import type { FormEvent } from 'react'

export function SourceSummary({ group }: { group: CardGroup }) {
  const selected = group.items.filter(item => sourceSelected(item, group.overrides))
  const first = selected[0] ?? group.items[0]
  return (
    <div className="text-xs text-gray-700 dark:text-gray-300 break-words">
      {group.loose > 0 && <p>Fora dos fichários ×{group.loose}</p>}
      {first && (
        <p>{!selected.length && 'Desmarcado · '}{first.where} · Folha {first.pageNumber}, espaço {first.slotNumber}
          {group.items.length > 1 && ` +${group.items.length - 1}`}
        </p>
      )}
    </div>
  )
}

export default function DeckSourcesDialog({ card, group, onSave, onClose }: {
  card: { name: string; set_name?: string | null; quantity: number }; group: CardGroup
  onSave: (preference: Required<SourcePreference>) => Promise<unknown>; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [loose, setLoose] = useState(String(group.loose))
  const [overrides, setOverrides] = useState(group.overrides)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const quantity = Number(loose)
  const valid = Number.isInteger(quantity) && quantity >= 0 && quantity <= 9999
  const available = availableCopies(group.items, valid ? quantity : 0, overrides)
  const missing = Math.max(0, group.required - available)

  useEffect(() => {
    const box = dialog.current
    box?.showModal()
    return () => box?.close()
  }, [])

  function toggle(item: SourceItem, checked: boolean) {
    const next = { ...overrides }
    if (checked === item.isExcess) delete next[item.key]
    else next[item.key] = checked
    setOverrides(next)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || !valid) return
    setSaving(true)
    setError('')
    try {
      await onSave({ card_ref: group.ref, loose_quantity: quantity, overrides })
      onClose()
    } catch {
      setError('Não foi possível salvar suas escolhas. Tente novamente.')
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="source-heading" onCancel={e => { e.preventDefault(); if (!saving) onClose() }}
      className="m-auto w-[min(28rem,94vw)] max-h-[90dvh] overflow-auto rounded-2xl bg-white text-gray-900 backdrop:bg-black/50 shadow-xl dark:bg-slate-900 dark:text-gray-100">
      <form onSubmit={submit} className="p-5 space-y-4 text-sm">
        <header>
          <h2 id="source-heading" className="text-lg font-bold break-words">{card.name}</h2>
          <p className="text-gray-600 dark:text-gray-300">{card.set_name || 'Cópias no deck'} · {group.required}×{group.required !== card.quantity && ' (todos os idiomas)'}</p>
        </header>
        <fieldset className="space-y-4" disabled={saving}>
          <div>
            <label className="block font-semibold" htmlFor="loose-copies">Cópias fora dos fichários</label>
            <input id="loose-copies" type="number" min="0" max="9999" step="1" inputMode="numeric" value={loose}
              onChange={e => setLoose(e.target.value)} onFocus={e => e.target.select()}
              className="w-full mt-1 rounded-lg border border-gray-300 px-3 py-2 text-base dark:bg-slate-800 dark:border-white/20" />
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">Informe só as cópias soltas, sem repetir as marcadas abaixo.</p>
          </div>
          {group.items.length ? (
            <fieldset>
              <legend className="font-semibold">Onde encontrei a carta</legend>
              <p className="text-xs mt-1 mb-2 text-gray-600 dark:text-gray-300">Marque os espaços que pode usar neste deck. As cartas ficam onde estão.</p>
              {group.items.map(item => (
                <label key={item.key} className="flex cursor-pointer gap-3 items-center py-3 border-t border-gray-200 dark:border-white/10">
                  <input type="checkbox" checked={sourceSelected(item, overrides)} onChange={e => toggle(item, e.target.checked)} className="size-5 shrink-0 accent-violet-600" />
                  <span className="flex-1 min-w-0 break-words">
                    <strong>{item.where}</strong>
                    <span className="block text-xs text-gray-600 dark:text-gray-300">Folha {item.pageNumber}, espaço {item.slotNumber}</span>
                  </span>
                  <span className="font-semibold">×{item.quantity}</span>
                </label>
              ))}
            </fieldset>
          ) : <p className="text-gray-600 dark:text-gray-300">{group.valid ? 'Nenhuma cópia encontrada no Excesso ou nos fichários.' : 'Carta sem identificação. Use a contagem manual.'}</p>}
        </fieldset>
        <p role="status" className="rounded-lg p-3 font-semibold bg-violet-50 text-violet-900 dark:bg-violet-400/15 dark:text-violet-200">
          {valid ? `Tenho ${Math.min(group.required, available)} de ${group.required} · ${missing === 0 ? 'Completo' : missing === 1 ? 'Falta 1' : 'Faltam ' + missing}` : 'Informe uma quantidade inteira de 0 a 9.999.'}
        </p>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 p-2 rounded-lg border border-gray-300 dark:border-white/20">Cancelar</button>
          <button type="submit" disabled={saving || !valid} className="flex-1 p-2 rounded-lg font-semibold text-white bg-violet-700 hover:bg-violet-800 dark:bg-violet-600 disabled:opacity-60">{saving ? 'Salvando…' : 'Salvar cópias'}</button>
        </div>
      </form>
    </dialog>
  )
}

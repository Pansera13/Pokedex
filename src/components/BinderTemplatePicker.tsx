import { useEffect, useMemo, useState } from 'react'
import { listSets } from '../lib/tcgdex'
import { REGION_ALL, REGIONS } from '../lib/binderTemplates'
import type { SetSummary } from '../lib/tcgdex.ts'

// A escolha guarda região e set mesmo trocando de tipo (voltar ao tipo anterior mantém o que foi escolhido)
export type BinderTemplate = { kind: 'blank' | 'region' | 'set'; region?: string; set?: { id: string; name: string; total: number } | null }

const MAX_SETS_LISTED = 40
const KINDS: { id: BinderTemplate['kind']; label: string }[] = [
  { id: 'blank', label: 'Em branco' },
  { id: 'region', label: 'Pokédex por região' },
  { id: 'set', label: 'Set inteiro' },
]
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Modelo do fichário novo: { kind: 'blank' } | { kind: 'region', region } | { kind: 'set', set: { id, name, total } }
export default function BinderTemplatePicker({ value, onChange, disabled }: {
  value: BinderTemplate; onChange: (template: BinderTemplate) => void; disabled?: boolean
}) {
  const [sets, setSets] = useState<SetSummary[] | null>(null)
  const [setsError, setSetsError] = useState('')
  const [query, setQuery] = useState('')

  const wantsSets = value.kind === 'set'
  useEffect(() => {
    if (!wantsSets || sets) return
    let cancelled = false
    listSets()
      .then(list => { if (!cancelled) setSets(list) })
      .catch(err => { if (!cancelled) setSetsError(`Não foi possível carregar os sets. ${err?.message ?? ''}`.trim()) })
    return () => { cancelled = true }
  }, [wantsSets, sets])

  const matches = useMemo(() => {
    if (!sets) return []
    const q = fold(query.trim())
    const list = q ? sets.filter(s => fold(s.name).includes(q) || fold(s.englishName ?? '').includes(q) || s.id.toLowerCase().includes(q)) : sets
    return list.slice(0, MAX_SETS_LISTED)
  }, [sets, query])

  const choice = 'flex-1 py-2 px-2 rounded-xl text-xs font-semibold border-2 transition-colors'
  const on = 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
  const off = 'border-gray-200 superficie-vidro text-gray-500 dark:border-white/15 backdrop-blur-md dark:text-gray-400'
  const field = 'border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100'

  return (
    <div className="flex flex-col gap-2">
      {/* Rádios nativos (setas e Tab funcionam como esperado), com a aparência dos botões */}
      <fieldset className="flex gap-2" disabled={disabled}>
        <legend className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Modelo</legend>
        {KINDS.map(k => (
          <label key={k.id} className={`${choice} text-center cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 ${value.kind === k.id ? on : off}`}>
            <input
              type="radio" name="binder-template" value={k.id} checked={value.kind === k.id} className="sr-only"
              onChange={() => onChange({ ...value, kind: k.id, region: value.region ?? REGIONS[0] })}
            />
            {k.label}
          </label>
        ))}
      </fieldset>

      {value.kind === 'region' && (
        <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
          Região
          <select value={value.region} disabled={disabled} onChange={e => onChange({ ...value, region: e.target.value })} className={field}>
            {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
            <option value={REGION_ALL}>Todas (Pokédex Nacional)</option>
          </select>
        </label>
      )}

      {value.kind === 'set' && (
        <div className="flex flex-col gap-1">
          <input
            value={query} onChange={e => setQuery(e.target.value)} disabled={disabled}
            placeholder="Buscar set (ex.: 151, Evoluções Prismáticas)" aria-label="Buscar set" className={field}
          />
          {setsError && (
            <p role="alert" className="text-xs text-red-500 dark:text-red-400">
              {setsError} <button type="button" onClick={() => { setSetsError(''); setSets(null) }} className="underline">Tentar de novo</button>
            </p>
          )}
          {!sets && !setsError && <p className="text-xs text-gray-400 dark:text-gray-500">Carregando sets…</p>}
          {sets && (
            <ul className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 dark:border-white/15 divide-y divide-gray-100 dark:divide-white/10">
              {matches.length === 0 && <li className="px-3 py-2 text-xs text-gray-400 dark:text-gray-500">Nenhum set encontrado</li>}
              {matches.map(s => {
                const selected = value.set?.id === s.id
                return (
                  <li key={s.id}>
                    <button
                      type="button" disabled={disabled} aria-pressed={selected}
                      onClick={() => onChange({ ...value, set: { id: s.id, name: s.name, total: s.total } })}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm ${selected ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5'}`}
                    >
                      {s.logo ? <img src={s.logo} alt="" loading="lazy" className="w-10 h-5 object-contain shrink-0" /> : <span className="w-10 shrink-0" />}
                      <span className="flex-1 truncate">{s.name}</span>
                      <span className="text-xs text-gray-400 dark:text-gray-500 shrink-0">{s.total} cartas</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

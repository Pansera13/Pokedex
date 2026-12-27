import { useEffect, useState } from 'react'
import { formatBRL } from '../lib/prices'
import { COMPANIES, CONDITIONS, GRADES, priceDifference } from '../lib/physicalCard'
import { getEnglishCard } from '../lib/tcgdex'
import { findPsa10Reference } from '../lib/cardz'
import type { Psa10Reference as Psa10Data } from '../lib/cardz.ts'
import type { ChangeEvent } from 'react'

// Campos de carta física guardados na carta da Pokédex ou no espaço do fichário
export type PhysicalSource = {
  condition?: string | null; grading_company?: string | null; grade?: number | string | null
  purchase_price_brl?: number | string | null; purchase_date?: string | null
}
type PhysicalKey = keyof PhysicalSource
type PhysicalFieldsState = Record<PhysicalKey, string | number>
export type PhysicalCardState = {
  fields: PhysicalFieldsState
  update: (key: PhysicalKey, value: string) => void
  data: Partial<Record<PhysicalKey, string | number | null>>
}

const usd = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 100 ? 0 : 2 })
const day = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : null
}

// Carta graduada pela PSA: preço de referência PSA 10 e população (CardZ Marketcap).
// A carta é achada pelo nome em inglês, número, total do set e idioma; se houver dúvida, não mostra nada.
function Psa10Reference({ tcgdexId, language }: { tcgdexId: string; language: string }) {
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'none' | 'error'; ref: Psa10Data | null }>({ status: 'loading', ref: null })
  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading', ref: null })
    getEnglishCard(tcgdexId)
      .then(card => card && findPsa10Reference({
        name: card.name, number: card.localId, total: card.set?.cardCount?.official ?? null,
        language, setName: card.set?.name ?? null,
      }))
      .then(ref => { if (!cancelled) setState({ status: ref ? 'ok' : 'none', ref: ref ?? null }) })
      .catch(() => { if (!cancelled) setState({ status: 'error', ref: null }) })
    return () => { cancelled = true }
  }, [tcgdexId, language])

  if (state.status !== 'ok' || !state.ref) {
    const text = state.status === 'loading' ? 'Buscando referência PSA 10…'
      : state.status === 'error' ? 'CardZ fora do ar agora.'
      : language === 'OTHER' ? 'Referência PSA 10 só para cartas em inglês, português, japonês ou coreano.'
      : 'Sem referência PSA 10 para esta carta na CardZ.'
    return <p role="status" className="mt-2 text-xs text-gray-500 dark:text-gray-400">{text}</p>
  }
  const { ref } = state
  return (
    <div role="status" className="mt-2 rounded-lg bg-black/5 px-3 py-2 text-xs text-gray-700 dark:bg-white/5 dark:text-gray-200">
      <p><strong>PSA 10 (referência{language === 'PT_BR' ? ', edição em inglês' : ''}):</strong> {usd(ref.psa10Usd)}{ref.psa10AsOf && <span className="text-gray-500 dark:text-gray-400"> em {day(ref.psa10AsOf)}</span>}</p>
      {ref.populationPsa10 != null && <p>População PSA 10: {ref.populationPsa10.toLocaleString('pt-BR')}</p>}
      {ref.ungradedUsd != null && <p>Sem graduação: {usd(ref.ungradedUsd)}</p>}
      <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
        Fonte: <a href={ref.url} target="_blank" rel="noopener noreferrer" className="underline">CardZ Marketcap</a>{ref.asOf && `, dados de ${day(ref.asOf)}`}. Em dólar, não entra no valor da coleção.
      </p>
    </div>
  )
}

export function GradeBadge({ card }: { card?: { grading_company?: string | null; grade?: number | string | null } | null }) {
  if (!card?.grading_company || !COMPANIES.includes(card.grading_company) || !GRADES.includes(Number(card.grade))) return null
  return (
    <span className="absolute top-1 left-1 z-10 rounded-md bg-slate-950 px-1.5 py-1 text-[10px] leading-none font-bold text-amber-200 ring-1 ring-amber-300 shadow-md pointer-events-none">
      <span className="sr-only">Gradeada por </span>{card.grading_company} {Number(card.grade).toLocaleString('pt-BR')}
    </span>
  )
}

export function Result({ current, paid }: { current: number | null | undefined; paid: number | string | null | undefined }) {
  const diff = priceDifference(current, paid)
  if (diff == null) return null
  const tone = diff > 0 ? 'text-emerald-800 dark:text-emerald-300'
    : diff < 0 ? 'text-red-700 dark:text-red-300' : 'text-gray-700 dark:text-gray-300'
  return (
    <p className={`text-sm font-semibold ${tone}`} aria-live="polite">
      {diff > 0 ? 'Lucro estimado' : diff < 0 ? 'Prejuízo estimado' : 'Sem ganho ou perda'} · {formatBRL(diff)}
    </p>
  )
}

export function usePhysicalCard(card: PhysicalSource | null | undefined): PhysicalCardState {
  const [fields, setFields] = useState<PhysicalFieldsState>(() => ({
    condition: card?.condition ?? '',
    grading_company: card?.grading_company ?? '',
    grade: card?.grade ?? '',
    purchase_price_brl: card?.purchase_price_brl ?? '',
    purchase_date: card?.purchase_date ?? '',
  }))
  const update = (key: PhysicalKey, value: string) => setFields(prev => ({
    ...prev, [key]: value, ...(key === 'grading_company' && !value ? { grade: '' } : {}),
  }))
  // Omitir campos vazios novos para manter a edição de registros antigos antes da migração.
  const data: PhysicalCardState['data'] = {}
  for (const [key, value] of Object.entries(fields) as [PhysicalKey, string | number][]) {
    if (value === '' && card?.[key] == null) continue
    data[key] = value === '' ? null : ['grade', 'purchase_price_brl'].includes(key) ? Number(value) : value
  }
  return { fields, update, data }
}

const control = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-violet-400 dark:border-white/20 dark:bg-slate-900 dark:text-gray-100'
// reference: { tcgdexId, language } da carta, para a referência PSA 10 quando a graduação é PSA
export function PhysicalFields({ physical, current, reference }: {
  physical: PhysicalCardState; current: number | null | undefined; reference?: { tcgdexId?: string | null; language?: string | null } | null
}) {
  const { fields, update } = physical
  const bind = (key: PhysicalKey) => ({ value: fields[key], onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => update(key, e.target.value) })
  return (
    <fieldset className="min-w-0 border-t border-gray-200 pt-3 text-sm text-gray-700 dark:border-white/15 dark:text-gray-300">
      <legend className="pr-2 font-semibold">Carta física</legend>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2">Estado de conservação
          <select {...bind('condition')} className={control}>
            <option value="">Não informado</option>
            {CONDITIONS.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Gradeação
          <select {...bind('grading_company')} className={control}>
            <option value="">Sem gradeação</option>
            {COMPANIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Nota
          <select {...bind('grade')} disabled={!fields.grading_company} required={!!fields.grading_company} className={control + ' disabled:opacity-60'}>
            <option value="">—</option>
            {GRADES.map(n => <option key={n} value={n}>{n.toLocaleString('pt-BR')}</option>)}
          </select>
        </label>
        <label className="min-w-0 col-span-2 min-[440px]:col-span-1">Preço pago (R$)
          <input type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" placeholder="Por cópia" {...bind('purchase_price_brl')} className={control} />
        </label>
        <label className="min-w-0 col-span-2 min-[440px]:col-span-1">Data de compra
          <input type="date" {...bind('purchase_date')} className={control} />
        </label>
      </div>
      <div className="mt-2">
        <Result current={current} paid={fields.purchase_price_brl} />
        {fields.purchase_price_brl !== '' && current == null && <p className="text-xs">Informe o valor atual para calcular o resultado.</p>}
        {fields.grading_company === 'PSA' && reference?.tcgdexId && <Psa10Reference tcgdexId={reference.tcgdexId} language={reference.language ?? ''} />}
      </div>
    </fieldset>
  )
}

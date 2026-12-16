import { useState } from 'react'
import { formatBRL } from '../lib/prices'
import { COMPANIES, CONDITIONS, GRADES, priceDifference } from '../lib/physicalCard'

export function GradeBadge({ card }) {
  if (!COMPANIES.includes(card?.grading_company) || !GRADES.includes(Number(card.grade))) return null
  return (
    <span className="absolute top-1 left-1 z-10 rounded-md bg-slate-950 px-1.5 py-1 text-[10px] leading-none font-bold text-amber-200 ring-1 ring-amber-300 shadow-md pointer-events-none">
      <span className="sr-only">Gradeada por </span>{card.grading_company} {Number(card.grade).toLocaleString('pt-BR')}
    </span>
  )
}

export function Result({ current, paid }) {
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

export function usePhysicalCard(card) {
  const [fields, setFields] = useState(() => ({
    condition: card?.condition ?? '',
    grading_company: card?.grading_company ?? '',
    grade: card?.grade ?? '',
    purchase_price_brl: card?.purchase_price_brl ?? '',
    purchase_date: card?.purchase_date ?? '',
  }))
  const update = (key, value) => setFields(prev => ({
    ...prev, [key]: value, ...(key === 'grading_company' && !value ? { grade: '' } : {}),
  }))
  // Omitir campos vazios novos para manter a edição de registros antigos antes da migração.
  const data = {}
  for (const [key, value] of Object.entries(fields)) {
    if (value === '' && card?.[key] == null) continue
    data[key] = value === '' ? null : ['grade', 'purchase_price_brl'].includes(key) ? Number(value) : value
  }
  return { fields, update, data }
}

const control = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-violet-400 dark:border-white/20 dark:bg-slate-900 dark:text-gray-100'
export function PhysicalFields({ physical, current }) {
  const { fields, update } = physical
  const bind = key => ({ value: fields[key], onChange: e => update(key, e.target.value) })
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
      </div>
    </fieldset>
  )
}

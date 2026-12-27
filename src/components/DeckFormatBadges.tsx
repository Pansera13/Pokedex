import { FORMATS, FORMAT_LABELS } from '../lib/deckLegality'
import type { Format, FormatResult } from '../lib/deckLegality.ts'

const STYLE: Record<FormatResult['status'], string> = {
  legal: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200',
  illegal: 'border-red-300 bg-red-50 text-red-700 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200',
  unknown: 'border-gray-300 bg-gray-50 text-gray-600 dark:border-white/20 dark:bg-white/5 dark:text-gray-300',
}

function label(format: Format, info: FormatResult | null | undefined): string {
  const name = FORMAT_LABELS[format]
  if (!info) return `${name} …`
  if (info.status === 'legal') return `${name} ✓`
  if (info.status === 'illegal') return `${name} ✗ ${info.illegal.length}`
  return `${name} ?`
}

function description(format: Format, info: FormatResult | null | undefined): string {
  const name = FORMAT_LABELS[format]
  if (!info) return `Verificando ${name}…`
  if (info.status === 'legal') return `Legal em ${name}`
  if (info.status === 'illegal') return `${info.illegal.length} ${info.illegal.length === 1 ? 'carta não é legal' : 'cartas não são legais'} em ${name}`
  return `${info.unknown.length} ${info.unknown.length === 1 ? 'carta não verificada' : 'cartas não verificadas'} em ${name}`
}

// Selos Standard / Expanded do deck; clicar escolhe qual formato destaca as cartas
// formats: resultado de deckFormats (null enquanto carrega); selected/onSelect: formato do destaque (opcional)
export default function DeckFormatBadges({ formats, selected, onSelect, error }: {
  formats: Record<Format, FormatResult> | null; selected?: Format | null; onSelect?: (format: Format) => void; error?: string
}) {
  const chip = 'text-xs font-semibold px-2.5 py-1 rounded-full border'
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div role="group" aria-label={onSelect ? 'Formato do destaque' : 'Legalidade do deck'} aria-live="polite" className="flex gap-1.5">
        {FORMATS.map(f => {
          const info = formats?.[f] ?? null
          const tone = STYLE[info?.status ?? 'unknown']
          // Sem onSelect (importação) é só um selo; o texto visível continua no nome acessível
          if (!onSelect) {
            return <span key={f} title={description(f, info)} className={`${chip} ${tone}`}>{label(f, info)}<span className="sr-only">: {description(f, info)}</span></span>
          }
          const isSelected = selected === f
          return (
            <button
              key={f} type="button" onClick={() => onSelect(f)} aria-pressed={isSelected} title={description(f, info)}
              className={`${chip} ${tone} ${isSelected ? 'ring-2 ring-violet-400 ring-offset-1 dark:ring-offset-[#1C1B33]' : ''}`}
            >
              {label(f, info)}<span className="sr-only">: {description(f, info)}{isSelected ? ', destacado nas cartas' : ''}</span>
            </button>
          )
        })}
      </div>
      {error
        ? <span className="text-xs text-amber-600 dark:text-amber-400">{error}</span>
        : <span className="text-[11px] text-gray-500 dark:text-gray-400">Legalidade da TCGdex</span>}
    </div>
  )
}

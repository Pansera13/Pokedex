// Barra de progresso de um set: cartas oficiais (violeta) ou secretas (âmbar)
const TONES: Record<'main' | 'secret', string> = {
  main: 'bg-violet-600 dark:bg-violet-400',
  secret: 'bg-amber-500 dark:bg-amber-400',
}

// label: texto visível; ariaLabel: nome para leitor de tela (na lista, com o nome do set)
export default function SetProgressBar({ label, ariaLabel, have, total, tone = 'main', compact = false }: {
  label: string; ariaLabel?: string; have: number; total: number; tone?: 'main' | 'secret'; compact?: boolean
}) {
  // Arredonda para baixo (só mostra 100% com o set completo) e nunca passa de 100%
  const pct = total ? Math.min(100, Math.floor((have / total) * 100)) : 0
  return (
    <div className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1'}`}>
      <div className={`flex justify-between ${compact ? 'text-[11px]' : 'text-xs'} text-gray-600 dark:text-gray-300`} aria-hidden="true">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{have}/{total} · {pct}%</span>
      </div>
      <div role="progressbar" aria-label={ariaLabel ?? label} aria-valuemin={0} aria-valuemax={Math.max(total, 1)} aria-valuenow={Math.min(have, Math.max(total, 1))}
        aria-valuetext={`${have} de ${total} (${pct}%)`}
        className={`w-full ${compact ? 'h-1.5' : 'h-2.5'} rounded-full bg-gray-200 overflow-hidden dark:bg-white/10`}>
        <div className={`h-full rounded-full transition-[width] ${TONES[tone]}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

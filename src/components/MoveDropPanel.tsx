import { useState } from 'react'
import type { MoveDestination } from '../hooks/useMoveDestinations.ts'

// PC: painel que aparece enquanto uma carta é arrastada; soltar num destino abre a escolha do espaço
export default function MoveDropPanel({ destinations, error, onDrop }: {
  destinations: MoveDestination[] | null; error: string; onDrop: (destination: MoveDestination) => void
}) {
  const [over, setOver] = useState<string | null>(null)
  return (
    <aside aria-label="Mover carta para" className="fixed right-4 top-24 bottom-6 z-40 w-60 flex flex-col gap-2 rounded-2xl card-por-do-sol p-3 shadow-xl overflow-y-auto">
      <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Solte para mover</p>
      {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}
      {!destinations && !error && <p className="text-xs text-gray-500 dark:text-gray-400">Carregando fichários…</p>}
      {destinations?.length === 0 && <p className="text-xs text-gray-500 dark:text-gray-400">Você não tem outro fichário.</p>}
      {destinations?.map(d => (
        <div
          key={d.key}
          onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(d.key) }}
          onDragLeave={() => setOver(o => (o === d.key ? null : o))}
          onDrop={e => { e.preventDefault(); setOver(null); onDrop(d) }}
          className={`rounded-xl border-2 border-dashed px-3 py-3 text-sm transition-colors ${over === d.key
            ? 'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'
            : 'border-gray-300 text-gray-700 dark:border-white/20 dark:text-gray-200'}`}
        >
          {d.isExcess ? '📦 ' : '📒 '}{d.label}
          {d.isExcess && <span className="block text-[11px] text-gray-500 dark:text-gray-400">soma se a carta já estiver lá</span>}
        </div>
      ))}
    </aside>
  )
}

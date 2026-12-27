import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'

// Anel de progresso em SVG que se preenche até pct (0–100) ao aparecer. O texto do meio vem em children;
// label é o que o leitor de tela anuncia. Sem animação para quem prefere menos movimento (motion-safe)
export default function ProgressRing({ pct, size = 160, stroke = 14, label, children }: {
  pct: number; size?: number; stroke?: number; label: string; children?: ReactNode
}) {
  const gradientId = `anel-${useId().replace(/:/g, '')}`
  const target = Math.max(0, Math.min(100, Number(pct) || 0))
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setShown(target), 30) // começa vazio e anima até o valor
    return () => clearTimeout(timer)
  }, [target])

  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  return (
    <div role="img" aria-label={label} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#db2777" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-violet-100 dark:stroke-white/10" />
        {target > 0 && <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
          stroke={`url(#${gradientId})`} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - shown / 100)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-out" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">{children}</div>
    </div>
  )
}

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CardDetails } from '../lib/tcgdex.ts'

// Destino da busca de cartas do menu. Por padrão a carta escolhida abre o cadastro na Pokédex;
// uma tela (ex.: o Excesso) pode registrar outro destino enquanto estiver aberta.
export type CardSearchTarget = { label: string; onChoose: (prefill: CardDetails) => unknown }
type TargetContext = { target: CardSearchTarget | null; setTarget: (target: CardSearchTarget | null) => void }

const CardSearchTargetContext = createContext<TargetContext>({ target: null, setTarget: () => {} })

export function CardSearchTargetProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<CardSearchTarget | null>(null)
  return (
    <CardSearchTargetContext.Provider value={{ target, setTarget }}>
      {children}
    </CardSearchTargetContext.Provider>
  )
}

export function useCardSearchTarget(): CardSearchTarget | null {
  return useContext(CardSearchTargetContext).target
}

// Registra um destino enquanto `enabled` for verdadeiro. `onChoose` pode mudar a cada render:
// o destino registrado sempre chama a versão mais recente.
export function useRegisterCardSearchTarget({ enabled, label, onChoose }: { enabled: boolean } & CardSearchTarget): void {
  const { setTarget } = useContext(CardSearchTargetContext)
  const latest = useRef(onChoose)
  useEffect(() => { latest.current = onChoose })

  useEffect(() => {
    if (!enabled) return
    setTarget({ label, onChoose: prefill => latest.current(prefill) })
    return () => setTarget(null)
  }, [enabled, label, setTarget])
}

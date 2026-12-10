import { createContext, useContext, useEffect, useRef, useState } from 'react'

// Destino da busca de cartas do menu. Por padrão a carta escolhida abre o cadastro na Pokédex;
// uma tela (ex.: o Excesso) pode registrar outro destino enquanto estiver aberta.
const CardSearchTargetContext = createContext({ target: null, setTarget: () => {} })

export function CardSearchTargetProvider({ children }) {
  const [target, setTarget] = useState(null)
  return (
    <CardSearchTargetContext.Provider value={{ target, setTarget }}>
      {children}
    </CardSearchTargetContext.Provider>
  )
}

export function useCardSearchTarget() {
  return useContext(CardSearchTargetContext).target
}

// Registra um destino enquanto `enabled` for verdadeiro. `onChoose` pode mudar a cada render:
// o destino registrado sempre chama a versão mais recente.
export function useRegisterCardSearchTarget({ enabled, label, onChoose }) {
  const { setTarget } = useContext(CardSearchTargetContext)
  const latest = useRef(onChoose)
  useEffect(() => { latest.current = onChoose })

  useEffect(() => {
    if (!enabled) return
    setTarget({ label, onChoose: prefill => latest.current(prefill) })
    return () => setTarget(null)
  }, [enabled, label, setTarget])
}

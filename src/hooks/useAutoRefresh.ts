import { useEffect, useRef } from 'react'
import { COLLECTION_CHANGED, subscribeOtherTabs } from '../lib/collectionEvents.ts'

export const AUTO_REFRESH_MS = 15_000
const REFRESH_TIMEOUT_MS = 20_000 // consulta travada não pode parar a atualização da tela para sempre

export type Reload = (ctx: { isStale: () => boolean }) => unknown
export type AutoRefreshOptions = { enabled?: boolean; paused?: boolean; key?: string }

const withTimeout = <T,>(promise: Promise<T>) => Promise.race([
  promise,
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REFRESH_TIMEOUT_MS)),
])

// Relê os dados da tela a cada 15 s, quando a aba volta a ficar visível, quando a internet volta e quando o app
// avisa que a coleção mudou (nesta aba ou em outra do mesmo navegador).
// - Aba escondida: não consulta nada
// - paused = true (formulário aberto, gravação em andamento): não relê; ao sair da pausa, relê na hora
// - key: o alvo da tela (ex.: `${userId}:${fichárioId}`). Trocou de alvo, respostas antigas são descartadas
// - Nunca roda duas releituras juntas; um aviso que chega no meio de uma releitura dispara outra logo depois
// reload recebe { isStale } e deve conferir isStale() depois do await, antes de mexer no estado:
// é true quando a tela trocou de alvo, entrou em pausa ou foi desmontada enquanto a leitura acontecia
export function useAutoRefresh(reload: Reload, { enabled = true, paused = false, key = '' }: AutoRefreshOptions = {}): void {
  const latest = useRef(reload)
  const pausedRef = useRef(paused)
  const generation = useRef(0) // muda quando o alvo troca ou a tela entra em pausa
  const runRef = useRef<(() => void) | null>(null)
  const wasPaused = useRef(paused)

  useEffect(() => { latest.current = reload })

  useEffect(() => {
    pausedRef.current = paused
    if (paused) generation.current++ // leitura que começou antes da edição não mexe na tela durante ela
    else if (wasPaused.current) runRef.current?.() // saiu da edição: pega o que mudou enquanto estava parado
    wasPaused.current = paused
  }, [paused])

  useEffect(() => {
    if (!enabled) return
    generation.current++
    let running = false
    let pending = false
    let stopped = false
    let lastRunAt = Date.now() // a tela acabou de carregar os dados
    async function run(): Promise<void> {
      if (stopped || pausedRef.current || document.visibilityState === 'hidden') return
      if (running) { pending = true; return }
      running = true
      lastRunAt = Date.now()
      const mine = generation.current
      const isStale = () => stopped || pausedRef.current || generation.current !== mine
      try {
        await withTimeout(Promise.resolve(latest.current({ isStale })))
      } catch {
        generation.current++ // falhou ou travou: se a resposta chegar depois, já está velha
      } finally {
        running = false
      }
      if (pending && !stopped) { pending = false; run() }
    }
    const runNow = () => { run() }
    runRef.current = runNow
    // Voltou para a aba ou a internet voltou: só relê se passou um ciclo inteiro desde a última leitura
    // (quem alterna de aba toda hora não dispara uma consulta a cada troca)
    const catchUp = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRunAt >= AUTO_REFRESH_MS) run()
    }
    const timer = setInterval(runNow, AUTO_REFRESH_MS)
    const unsubscribe = subscribeOtherTabs(runNow)
    document.addEventListener('visibilitychange', catchUp)
    window.addEventListener('online', catchUp)
    window.addEventListener(COLLECTION_CHANGED, runNow)
    return () => {
      stopped = true
      runRef.current = null
      clearInterval(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', catchUp)
      window.removeEventListener('online', catchUp)
      window.removeEventListener(COLLECTION_CHANGED, runNow)
    }
  }, [enabled, key])
}

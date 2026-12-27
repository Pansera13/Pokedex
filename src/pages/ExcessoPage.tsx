import { useEffect, useState } from 'react'
import { useSession } from '../contexts/AuthContext'
import { getOrCreateInternal, EXCESSO } from '../lib/ficharios'
import FicharioDetailPage from './FicharioDetailPage'

// Área de cartas em excesso: um fichário interno por usuário, criado na primeira visita
export default function ExcessoPage() {
  const session = useSession()
  const [ficharioId, setFicharioId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getOrCreateInternal(session.user.id, EXCESSO, { cols: 3, rows: 3 }).then(({ fichario, error: err }) => {
      if (cancelled) return
      if (err || !fichario) setError(err ?? 'Não foi possível abrir o Excesso.')
      else setFicharioId(fichario.id)
    })
    return () => { cancelled = true }
  }, [session.user.id])

  if (error) return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">Não foi possível abrir o Excesso. Verifique sua conexão.</p>
      <p className="text-xs text-gray-400 dark:text-gray-500">{error}</p>
      <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-violet-600 text-white font-semibold dark:bg-violet-500">Tentar de novo</button>
    </div>
  )
  if (!ficharioId) return (
    <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol dark:text-gray-500">Carregando…</div>
  )
  return <FicharioDetailPage ficharioId={ficharioId} />
}

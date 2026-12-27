import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.ts'
import { EXCESSO, isInternalName } from '../lib/ficharios.ts'
import type { MoveTarget } from '../lib/ficharios.ts'

export type MoveDestination = {
  key: string
  label: string
  target: MoveTarget
  ficharioId?: string
  cols?: number
  rows?: number
  isExcess: boolean
}

// Destinos de "Mover para…": os fichários do usuário (menos o atual e os internos) + Excesso.
export function useMoveDestinations(
  userId: string | null | undefined,
  current: { id?: string; name?: string } | null | undefined,
  enabled: boolean,
): { destinations: MoveDestination[] | null; error: string } {
  const [state, setState] = useState<{ destinations: MoveDestination[] | null; error: string }>({ destinations: null, error: '' })
  const currentId = current?.id
  const currentIsExcess = current?.name === EXCESSO

  useEffect(() => {
    if (!enabled || !userId) return
    let cancelled = false
    supabase.from('ficharios').select('id, name, cols, rows').eq('user_id', userId).order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) { setState({ destinations: null, error: `Não foi possível carregar seus fichários. ${error.message}` }); return }
        const binders: MoveDestination[] = (data ?? [])
          .filter(b => b.id !== currentId && !isInternalName(b.name))
          .map(b => ({ key: b.id, label: b.name, target: { ficharioId: b.id }, ficharioId: b.id, cols: b.cols, rows: b.rows, isExcess: false }))
        const excess: MoveDestination[] = currentIsExcess ? [] : [{ key: EXCESSO, label: 'Excesso', target: { excess: true }, isExcess: true }]
        setState({ destinations: [...excess, ...binders], error: '' })
      })
    return () => { cancelled = true }
  }, [enabled, userId, currentId, currentIsExcess])

  return state
}

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EXCESSO, isInternalName } from '../lib/ficharios'

// Destinos de "Mover para…": os fichários do usuário (menos o atual e os internos) + Excesso.
// → { destinations: [{ key, label, target, ficharioId?, cols?, rows?, isExcess }] | null, error }
export function useMoveDestinations(userId, current, enabled) {
  const [state, setState] = useState({ destinations: null, error: '' })
  const currentId = current?.id
  const currentIsExcess = current?.name === EXCESSO

  useEffect(() => {
    if (!enabled || !userId) return
    let cancelled = false
    supabase.from('ficharios').select('id, name, cols, rows').eq('user_id', userId).order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) { setState({ destinations: null, error: `Não foi possível carregar seus fichários. ${error.message}` }); return }
        const binders = (data ?? [])
          .filter(b => b.id !== currentId && !isInternalName(b.name))
          .map(b => ({ key: b.id, label: b.name, target: { ficharioId: b.id }, ficharioId: b.id, cols: b.cols, rows: b.rows, isExcess: false }))
        const excess = currentIsExcess ? [] : [{ key: EXCESSO, label: 'Excesso', target: { excess: true }, isExcess: true }]
        setState({ destinations: [...excess, ...binders], error: '' })
      })
    return () => { cancelled = true }
  }, [enabled, userId, currentId, currentIsExcess])

  return state
}

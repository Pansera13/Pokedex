import { useCallback, useState } from 'react'
import { supabase } from '../lib/supabase.ts'

// Tabelas com id + is_public que a tela pode alternar
export type VisibilityTable = 'ficharios' | 'decks' | 'profile_settings' | 'wishlist_settings'

export type VisibilityDialogProps = {
  open: boolean
  busy: boolean
  error: string
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => Promise<void>
  onCancel: () => void
}

// Troca público/privado com confirmação dentro do app.
// Só atualiza a tela depois que o banco confirma o novo valor.
export function useFicharioVisibility({ ficharioId, isPublic, onSaved, nome = 'este fichário', feminino = false, publicMessage = 'Qualquer pessoa com o link poderá ver.', table = 'ficharios' }: {
  ficharioId: string | null | undefined
  isPublic: boolean
  onSaved: (isPublic: boolean) => void
  nome?: string
  feminino?: boolean
  publicMessage?: string
  table?: VisibilityTable
}): { request: () => void; dialogProps: VisibilityDialogProps } {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const next = !isPublic

  const request = useCallback(() => {
    if (!ficharioId) return
    setError('')
    setOpen(true)
  }, [ficharioId])

  const cancel = useCallback(() => { if (!busy) setOpen(false) }, [busy])

  async function confirm() {
    if (busy || !ficharioId) return
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase
      .from(table)
      .update({ is_public: next })
      .eq('id', ficharioId)
      .select('is_public')
      .single()
    setBusy(false)
    if (err || !data) {
      setError(`Não foi possível salvar. ${err?.message ?? 'O banco não confirmou a alteração.'}`)
      return
    }
    onSaved(data.is_public)
    setOpen(false)
  }

  const dialogProps = {
    open,
    busy,
    error,
    title: `Tornar ${nome} ${next ? (feminino ? 'pública' : 'público') : (feminino ? 'privada' : 'privado')}?`,
    message: next
      ? publicMessage
      : 'O link deixará de funcionar para outras pessoas.',
    confirmLabel: next ? `🌐 Tornar ${feminino ? 'pública' : 'público'}` : `🔒 Tornar ${feminino ? 'privada' : 'privado'}`,
    onConfirm: confirm,
    onCancel: cancel,
  }

  return { request, dialogProps }
}

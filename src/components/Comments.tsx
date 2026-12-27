import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../contexts/AuthContext'
import { listComments, addComment, deleteComment, commentCount, COMMENT_MAX } from '../lib/social'
import ConfirmDialog from './ConfirmDialog'
import type { FormEvent } from 'react'
import type { Comment, SocialTarget } from '../lib/social.ts'

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// Comentários de um fichário ou deck público. Apaga quem escreveu ou o dono (ownerId).
// target: { type: 'fichario' | 'deck', id }
type CommentsState = { status: 'loading' | 'ok' | 'error' | 'unavailable'; comments: Comment[]; message?: string }
type CommentsProps = { target: SocialTarget; ownerId: string; isPublic: boolean }

export default function Comments({ target, ownerId, isPublic }: CommentsProps) {
  const { session, profile } = useAuth()
  const userId = session?.user?.id ?? null
  const isOwner = !!userId && userId === ownerId
  const [state, setState] = useState<CommentsState>({ status: 'loading', comments: [] })
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Comment | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let cancelled = false
    listComments(target).then(result => {
      if (cancelled) return
      if ('unavailable' in result) setState({ status: 'unavailable', comments: [] })
      else if ('error' in result) setState({ status: 'error', comments: [], message: result.error })
      else setState({ status: 'ok', comments: result.comments })
    })
    return () => { cancelled = true }
  }, [target.type, target.id, userId])

  if (state.status === 'unavailable') return null
  // Privado e sem comentários: some (o dono ainda vê os antigos)
  if (!isPublic && state.status === 'ok' && !state.comments.length) return null

  async function send(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    setSending(true)
    setError('')
    const { comment, error: err } = await addComment(target, text)
    setSending(false)
    if (err || !comment) { setError(`Não foi possível comentar. ${err ?? ''}`.trim()); return }
    setState(prev => ({ ...prev, comments: [...prev.comments, { ...comment, author: profile?.display_name ?? null }] }))
    setText('')
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const err = await deleteComment(pendingDelete.id)
    setDeleting(false)
    if (err) { setError(`Não foi possível apagar. ${err}`); setPendingDelete(null); return }
    setState(prev => ({ ...prev, comments: prev.comments.filter(c => c.id !== pendingDelete.id) }))
    setPendingDelete(null)
  }

  const count = state.comments.length
  return (
    <section aria-labelledby={`comentarios-${target.id}`} className="superficie-vidro rounded-xl px-4 py-3 backdrop-blur-md flex flex-col gap-3">
      <h2 id={`comentarios-${target.id}`} className="text-sm font-bold text-gray-700 dark:text-gray-300">
        Comentários <span className="font-normal text-gray-400 dark:text-gray-500">({count})</span>
      </h2>

      {state.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando…</p>}
      {state.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar os comentários. {state.message}</p>}
      {state.status === 'ok' && !count && <p className="text-sm text-gray-500 dark:text-gray-400">Ninguém comentou ainda.</p>}

      {count > 0 && (
        <ul className="flex flex-col gap-2">
          {state.comments.map(c => (
            <li key={c.id} className="rounded-lg bg-white/60 px-3 py-2 dark:bg-white/5">
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">{c.author ?? 'Usuário'}</span>
                {c.user_id === ownerId && <span className="text-[10px] px-1.5 rounded bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">dono</span>}
                <time dateTime={c.created_at} className="text-[11px] text-gray-400 dark:text-gray-500">{dateFmt.format(new Date(c.created_at))}</time>
                {(c.user_id === userId || isOwner) && (
                  <button type="button" onClick={() => setPendingDelete(c)} aria-label="Apagar comentário"
                    className="ml-auto text-xs text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400">Apagar</button>
                )}
              </div>
              <p className="text-sm text-gray-700 whitespace-pre-wrap break-words dark:text-gray-300">{c.body}</p>
            </li>
          ))}
        </ul>
      )}

      {isPublic && state.status !== 'error' && (userId ? (
        <form onSubmit={send} className="flex flex-col gap-2">
          <label htmlFor={`novo-comentario-${target.id}`} className="sr-only">Escrever comentário</label>
          <textarea id={`novo-comentario-${target.id}`} rows={2} maxLength={COMMENT_MAX} value={text} onChange={e => setText(e.target.value)}
            placeholder="Escreva um comentário…"
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-violet-200 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-gray-400 dark:text-gray-500">{text.length}/{COMMENT_MAX}</span>
            <button type="submit" disabled={sending || !text.trim()}
              className="ml-auto px-3 py-1.5 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
              {sending ? 'Enviando…' : 'Comentar'}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">Entre na sua conta para comentar.</p>
      ))}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

      <ConfirmDialog open={!!pendingDelete} danger title="Apagar comentário?"
        message="O comentário some para todo mundo. Isso não pode ser desfeito."
        confirmLabel="Apagar" busy={deleting} busyLabel="Apagando…"
        onConfirm={confirmDelete} onCancel={() => setPendingDelete(null)} />
    </section>
  )
}

// Botão "💬 N" que abre os comentários numa gaveta lateral (usado no fichário, onde a página não rola).
// Some quando as tabelas sociais não existem ou quando é privado e não há comentários.
export function CommentsButton({ target, ownerId, isPublic, compact = false }: CommentsProps & { compact?: boolean }) {
  const [count, setCount] = useState<number | { unavailable: true } | null>(null)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    commentCount(target).then(c => { if (!cancelled) setCount(c) })
    return () => { cancelled = true }
  }, [target.type, target.id, open])

  // Gaveta: foco no "Fechar", Esc fecha, Tab fica dentro e o foco volta ao botão ao fechar
  useEffect(() => {
    if (!open) return
    const drawer = closeRef.current?.closest('[role="dialog"]')
    closeRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); return }
      if (e.key !== 'Tab' || !drawer) return
      const items = [...drawer.querySelectorAll<HTMLButtonElement | HTMLTextAreaElement>('button, textarea, [href]')].filter(el => !el.disabled)
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    const button = buttonRef.current
    return () => { window.removeEventListener('keydown', onKey, true); button?.focus() }
  }, [open])

  if (count == null || typeof count === 'object' || (!isPublic && !count)) return null
  return (
    <>
      <button ref={buttonRef} type="button" onClick={() => setOpen(true)} aria-label={`Comentários (${count})`}
        className={`shrink-0 text-xs rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300 ${compact ? 'px-2 py-1' : 'px-3 py-1'}`}>
        💬 {compact ? count : `${count} ${count === 1 ? 'comentário' : 'comentários'}`}
      </button>
      {/* Portal: o cabeçalho do fichário tem backdrop-blur, que prende elementos fixed dentro dele */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <aside role="dialog" aria-modal="true" aria-label="Comentários" className="w-full sm:w-96 h-dvh overflow-y-auto bg-por-do-sol p-3 flex flex-col gap-2 shadow-2xl">
            <button ref={closeRef} type="button" onClick={() => setOpen(false)} className="self-end text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">Fechar ✕</button>
            <Comments key={target.id} target={target} ownerId={ownerId} isPublic={isPublic} />
          </aside>
        </div>,
        document.body
      )}
    </>
  )
}

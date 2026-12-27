import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Deckbox from './Deckbox'
import { uploadDeckCover, clearDeckCover } from '../lib/decks'
import type { DeckCard } from '../lib/decks.ts'
import type { ChangeEvent } from 'react'

// Tela para trocar a capa da deckbox: escolhe uma foto, vê a caixa montada com ela e salva.
// A foto vai na frente da caixa e as laterais são geradas a partir dela.
// Sem foto, a capa é a carta marcada com ⭐ (ou a automática).
export default function DeckCoverDialog({ userId, deck, cards, onSaved, onClose }: {
  userId: string; deck: { id: string; name: string; cover_card_id: string | null; cover_image_url: string | null }
  cards: DeckCard[]; onSaved: (patch: { cover_image_url: string | null }) => void; onClose: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null) // URL temporária da foto escolhida
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!file) { setPreview(null); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // permite escolher a mesma foto de novo
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('Escolha um arquivo de imagem.'); return }
    setError('')
    setFile(f)
  }

  async function save() {
    setBusy(true)
    setError('')
    const { url, error: err } = await uploadDeckCover(userId, deck, file)
    setBusy(false)
    if (err) { setError(`Não foi possível salvar a capa. ${err}`); return }
    onSaved({ cover_image_url: url ?? null })
  }

  async function removePhoto() {
    setBusy(true)
    setError('')
    const err = await clearDeckCover(deck)
    setBusy(false)
    if (err) { setError(`Não foi possível remover a foto. ${err}`); return }
    onSaved({ cover_image_url: null })
  }

  // Prévia: a caixa com a foto nova (ou a atual)
  const previewDeck = { ...deck, cover_image_url: preview ?? deck.cover_image_url }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="capa-titulo" className="card-por-do-sol rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-4">
        <h2 id="capa-titulo" className="text-lg font-bold text-gray-900 dark:text-gray-100">Capa da deckbox</h2>

        {/* A prévia não abre o deck (pointer-events-none) */}
        <div className="flex justify-center pointer-events-none" aria-hidden="true">
          <Deckbox deck={previewDeck} cards={cards} onOpen={() => {}} />
        </div>

        <p className="text-xs text-gray-600 dark:text-gray-400">
          A foto vai na frente da caixa (recortada no formato dela). As laterais e o topo são feitos a partir da mesma foto.
          Sem foto, a capa é a carta marcada com ⭐ no deck.
        </p>

        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy}
          className="px-4 py-2 rounded-xl border border-violet-300 text-violet-700 font-semibold hover:bg-violet-50 disabled:opacity-50 dark:border-violet-400/40 dark:text-violet-300 dark:hover:bg-violet-500/10">
          🖼️ {file ? 'Escolher outra foto' : 'Escolher foto'}
        </button>

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

        <div className="flex items-center gap-2 flex-wrap">
          {deck.cover_image_url && !file && (
            <button type="button" onClick={removePhoto} disabled={busy}
              className="px-3 py-2 rounded-xl text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/10">
              Remover foto
            </button>
          )}
          <button type="button" onClick={onClose} disabled={busy}
            className="ml-auto px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-white/10">
            Cancelar
          </button>
          <button type="button" onClick={save} disabled={!file || busy}
            className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
            {busy ? 'Salvando…' : 'Salvar capa'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

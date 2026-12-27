import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { DeckSummary } from '../lib/decks.ts'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../contexts/AuthContext'
import { listMyDecks, createDeck } from '../lib/decks'
import Deckbox from '../components/Deckbox'
import DeckImportDialog from '../components/DeckImportDialog'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame } from '../lib/collectionEvents'

export default function DecksPage() {
  const navigate = useNavigate()
  const session = useSession()
  const [decks, setDecks] = useState<DeckSummary[] | null>(null)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false) // janela "Importar deck do Pokémon TCG Live"

  useEffect(() => {
    let cancelled = false
    listMyDecks(session.user.id).then(({ decks: list, error: err }) => {
      if (cancelled) return
      if (err) setError(`Não foi possível carregar seus decks. ${err}`)
      else setDecks(list ?? [])
    })
    return () => { cancelled = true }
  }, [session.user.id])

  // Relê a cada 15 s (sem aviso de erro: falha passageira tenta de novo no próximo ciclo); parado ao criar um deck
  useAutoRefresh(async ({ isStale }) => {
    const { decks: list, error: err } = await listMyDecks(session.user.id)
    if (!err && list && !isStale()) setDecks(prev => keepIfSame(prev, list))
  }, { key: session.user.id, paused: creating || importing })

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!newName.trim()) { setError('Dê um nome ao deck.'); return }
    setCreating(true)
    setError('')
    const { id, error: err } = await createDeck(newName)
    setCreating(false)
    if (err) { setError(`Não foi possível criar o deck. ${err}`); return }
    navigate(`/decks/${id}`)
  }

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Meus Decks</h1>
          {decks && <span className="text-sm text-gray-400 dark:text-gray-500">{decks.length} deck(s)</span>}
        </div>
      </header>

      <div className="flex-1 p-4 sm:p-6 flex flex-col gap-6">
        <form onSubmit={handleCreate} className="flex gap-2 max-w-md">
          <input
            value={newName}
            onChange={e => { setNewName(e.target.value); setError('') }}
            placeholder="Nome do novo deck (ex: Charizard ex)"
            aria-label="Nome do novo deck"
            className="flex-1 min-w-0 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
          />
          <button type="submit" disabled={creating}
            className="shrink-0 px-4 py-2.5 bg-violet-600 text-white font-semibold rounded-xl hover:bg-violet-700 transition-colors disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
            {creating ? 'Criando…' : '+ Novo deck'}
          </button>
        </form>
        <button type="button" onClick={() => setImporting(true)}
          className="self-start -mt-3 text-sm px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-white/60 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">
          Importar deck do Pokémon TCG Live
        </button>
        {importing && <DeckImportDialog onClose={() => setImporting(false)} onCreated={id => navigate(`/decks/${id}`)} />}
        {error && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{error}</p>}

        {decks === null && !error && <p className="text-sm text-gray-400 dark:text-gray-500">Carregando…</p>}
        {decks?.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">Você ainda não tem decks. Crie o primeiro acima e adicione as cartas pela busca.</p>
        )}
        {decks && decks.length > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-10 pt-10">
            {decks.map(d => (
              <Deckbox key={d.id} deck={d} cards={d.deck_cards ?? []} onOpen={() => navigate(`/decks/${d.id}`)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

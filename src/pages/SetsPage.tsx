import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { SetSummary } from '../lib/tcgdex.ts'
import { Link, useSearchParams } from 'react-router-dom'
import { useSession } from '../contexts/AuthContext'
import { useCollection } from '../hooks/useCollection'
import { listSets } from '../lib/tcgdex'
import { ownedBySet, setCompletion } from '../lib/sets'
import { normalizeName } from '../lib/pokemonNames'
import SetProgressBar from '../components/SetProgressBar'

const ERROR_TEXT = 'text-sm text-red-500 dark:text-red-400'

const SetTile = memo(function SetTile({ set, completion }: { set: SetSummary; completion: ReturnType<typeof setCompletion> | null | undefined }) {
  return (
    <li>
      <Link to={`/sets/${encodeURIComponent(set.id)}`}
        className="card-por-do-sol rounded-2xl p-3 flex flex-col gap-2 h-full hover:ring-2 hover:ring-violet-400 focus-visible:ring-2 focus-visible:ring-violet-500 outline-none transition-shadow">
        <div className="h-12 flex items-center justify-center">
          {set.logo
            ? <img src={set.logo} alt="" loading="lazy" className="max-h-12 max-w-full object-contain" onError={e => { e.currentTarget.style.display = 'none' }} />
            : <span className="text-2xl" aria-hidden="true">🧩</span>}
        </div>
        <p className="text-sm font-semibold text-gray-900 truncate dark:text-gray-100" title={set.name}>{set.name}</p>
        {/* Espaço reservado enquanto a coleção carrega: o card não muda de altura */}
        <div className="flex flex-col gap-1.5 mt-auto min-h-8">
          {completion && (
            <>
              <SetProgressBar compact label={completion.secretTotal ? 'Set' : 'Cartas'} ariaLabel={`${set.name}: cartas do set`} have={completion.main} total={completion.mainTotal} />
              {completion.secretTotal > 0 && <SetProgressBar compact label="Secretas" ariaLabel={`${set.name}: secretas`} have={completion.secret} total={completion.secretTotal} tone="secret" />}
            </>
          )}
        </div>
      </Link>
    </li>
  )
})

// /sets: todas as coleções da TCGdex com o quanto o usuário já tem de cada uma
export default function SetsPage() {
  const session = useSession()
  const collection = useCollection(session.user.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const onlyMine = searchParams.get('meus') === '1'
  const [sets, setSets] = useState<{ status: 'loading' | 'ok' | 'error'; list: SetSummary[]; message?: string }>({ status: 'loading', list: [] })
  const [attempt, setAttempt] = useState(0) // "Tentar de novo"
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)

  useEffect(() => {
    let cancelled = false
    setSets(prev => ({ ...prev, status: 'loading' }))
    listSets()
      .then(list => { if (!cancelled) setSets({ status: 'ok', list }) })
      .catch((err: Error) => { if (!cancelled) setSets({ status: 'error', list: [], message: err.message }) })
    return () => { cancelled = true }
  }, [attempt])

  // Texto de busca de cada set (nome em pt, em inglês e id) calculado uma vez só
  const searchable = useMemo(() => sets.list.map(s => ({ set: s, haystack: [s.name, s.englishName, s.id].map(normalizeName).join(' ') })), [sets.list])
  const owned = useMemo(() => (collection.status === 'ok' ? ownedBySet(collection.items) : null), [collection])
  const completions = useMemo(() => (owned ? new Map(sets.list.map(s => [s.id, setCompletion(owned.get(s.id), s.official, s.total)])) : null), [owned, sets.list])

  const visible = useMemo(() => {
    const q = normalizeName(deferredSearch)
    return searchable
      .filter(({ haystack }) => !q || haystack.includes(q))
      .filter(({ set }) => !onlyMine || !owned || owned.has(set.id)) // filtro só depois de a coleção carregar
      .map(({ set }) => set)
  }, [searchable, deferredSearch, onlyMine, owned])

  const waitingForCollection = onlyMine && collection.status === 'loading'

  return (
    <div className="min-h-full bg-por-do-sol">
      <div className="max-w-5xl mx-auto px-4 py-5 flex flex-col gap-4">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100"><span aria-hidden="true">🧩 </span>Sets</h1>
        <div className="flex flex-col sm:flex-row gap-2">
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Pesquisar set… (ex.: 151, Base Set)"
            aria-label="Pesquisar set"
            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-400 dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/60" />
          <button type="button" aria-pressed={onlyMine} onClick={() => setSearchParams(onlyMine ? {} : { meus: '1' }, { replace: true })}
            className={`px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${onlyMine
              ? 'bg-violet-600 text-white dark:bg-violet-500'
              : 'superficie-vidro backdrop-blur-md text-gray-700 hover:bg-white/60 dark:text-gray-200 dark:hover:bg-white/10'}`}>
            Só os que já comecei
          </button>
        </div>

        {sets.status === 'loading' && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando os sets…</p>}
        {sets.status === 'error' && (
          <div role="alert" className="flex flex-wrap items-center gap-2">
            <p className={ERROR_TEXT}>Não foi possível carregar os sets. {sets.message}</p>
            <button type="button" onClick={() => setAttempt(a => a + 1)}
              className="px-3 py-1 rounded-lg text-sm border border-gray-200 text-gray-700 hover:bg-white/60 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">Tentar de novo</button>
          </div>
        )}
        {collection.status === 'error' && <p role="alert" className={ERROR_TEXT}>Não foi possível ler sua coleção. {collection.message}</p>}
        {waitingForCollection && <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Conferindo sua coleção…</p>}
        {sets.status === 'ok' && !waitingForCollection && !visible.length && (
          <p className="text-sm text-gray-500 dark:text-gray-400">{onlyMine ? 'Você ainda não tem cartas com identificação da TCGdex nesses sets.' : 'Nenhum set com esse nome.'}</p>
        )}
        {sets.status === 'ok' && !waitingForCollection && visible.length > 0 && (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {visible.map(s => <SetTile key={s.id} set={s} completion={completions?.get(s.id) ?? null} />)}
          </ul>
        )}
      </div>
    </div>
  )
}

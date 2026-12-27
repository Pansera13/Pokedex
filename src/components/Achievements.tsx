import { useEffect, useMemo, useState } from 'react'
import { pokedexProgress, cardsPerMonth } from '../lib/stats'
import { setProgress } from '../lib/sets'
import { buildAchievements } from '../lib/achievements'
import type { Medal as MedalData, SetProgress } from '../lib/achievements.ts'
import type { CollectionState } from '../hooks/useCollection.ts'

const GROUPS = ['Pokédex', 'Regiões', 'Coleções', 'Cartas por mês']
const SETS_SHOWN = 6 // coleções em andamento mostradas (as completas aparecem sempre)

function Medal({ m }: { m: MedalData }) {
  return (
    <li className={`relative min-w-0 rounded-xl px-3 py-2.5 flex items-center gap-3 border ${m.done
      ? 'bg-amber-50 border-amber-300 dark:bg-amber-500/10 dark:border-amber-400/40'
      : 'bg-white/50 border-gray-200 dark:bg-white/5 dark:border-white/10'}`}>
      <span className={`text-2xl shrink-0 ${m.done ? '' : 'grayscale opacity-40'}`} aria-hidden="true">{m.icon}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold line-clamp-2 ${m.done ? 'text-amber-800 dark:text-amber-300' : 'text-gray-700 dark:text-gray-300'}`} title={m.title}>
          {m.title}
        </p>
        <p className="text-[11px] text-gray-500 line-clamp-2 dark:text-gray-400">{m.description}</p>
        {!m.done && (
          <span className="mt-1 block h-1.5 rounded-full bg-gray-200 overflow-hidden dark:bg-white/10" aria-hidden="true">
            <span className="block h-full rounded-full bg-violet-500 dark:bg-violet-400" style={{ width: `${(m.current / m.goal) * 100}%` }} />
          </span>
        )}
      </div>
      <span className={`text-xs shrink-0 tabular-nums ${m.done ? 'font-bold text-amber-700 dark:text-amber-300' : 'text-gray-500 dark:text-gray-400'}`}>
        {m.done ? <><span aria-hidden="true">✓</span><span className="sr-only">Conquistada</span></> : `${m.current}/${m.goal}`}
      </span>
    </li>
  )
}

// Medalhas: % da Pokédex, regiões completas, coleções completas e cartas por mês
export default function Achievements({ collection }: { collection: CollectionState }) {
  const [sets, setSets] = useState<{ status: 'loading' | 'ok' | 'error'; list: SetProgress[]; failed: number }>({ status: 'loading', list: [], failed: 0 })
  const [showAllSets, setShowAllSets] = useState(false)

  const base = useMemo(() => collection.status === 'ok'
    ? { pokedex: pokedexProgress(collection.items), bestMonth: cardsPerMonth(collection.items).best }
    : null, [collection])

  // Tamanho das coleções vem da TCGdex (com cache); o resto já está pronto
  useEffect(() => {
    if (collection.status !== 'ok') return
    let cancelled = false
    setSets({ status: 'loading', list: [], failed: 0 })
    setProgress(collection.items)
      .then(({ list, failed }) => { if (!cancelled) setSets({ status: 'ok', list, failed }) })
      .catch(() => { if (!cancelled) setSets({ status: 'error', list: [], failed: 0 }) })
    return () => { cancelled = true }
  }, [collection])

  if (collection.status === 'loading') return <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Calculando medalhas…</p>
  if (!base) return null

  const medals = buildAchievements({ ...base, sets: sets.list })
  const doneCount = medals.filter(m => m.done).length

  return (
    <section className="w-full flex flex-col gap-3" aria-labelledby="medalhas">
      <h2 id="medalhas" className="text-sm font-medium text-gray-700 dark:text-gray-300">
        Medalhas <span className="font-normal text-gray-500 dark:text-gray-400">({doneCount} de {medals.length})</span>
      </h2>
      {GROUPS.map(group => {
        let list = medals.filter(m => m.group === group)
        let hidden = 0
        if (group === 'Coleções') {
          if (sets.status === 'loading') return <p key={group} role="status" className="text-sm text-gray-500 dark:text-gray-400">Carregando coleções…</p>
          const done = list.filter(m => m.done)
          const open = list.filter(m => !m.done)
          hidden = showAllSets ? 0 : Math.max(0, open.length - SETS_SHOWN)
          list = [...done, ...(showAllSets ? open : open.slice(0, SETS_SHOWN))]
        }
        return (
          <div key={group} className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{group}</h3>
            {list.length ? (
              <ul className="grid gap-2 grid-cols-1 sm:grid-cols-2">{list.map(m => <Medal key={m.id} m={m} />)}</ul>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {sets.status === 'error' || sets.failed > 0
                  ? 'Não foi possível consultar as coleções na TCGdex.'
                  : 'Cadastre cartas pela busca ou pela foto (elas guardam a coleção) para acompanhar coleções completas.'}
              </p>
            )}
            {group === 'Coleções' && sets.failed > 0 && (
              <p role="status" className="text-xs text-amber-600 dark:text-amber-400">{sets.failed} coleção(ões) não puderam ser consultadas na TCGdex agora. Tente de novo mais tarde.</p>
            )}
            {hidden > 0 && (
              <button type="button" onClick={() => setShowAllSets(true)} className="self-start text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400">
                Ver mais {hidden} coleções
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

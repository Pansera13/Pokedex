import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { PLACEHOLDER_URL } from '../lib/supabase'
import { getPokemonExtras } from '../lib/pokeapi'
import type { PokemonExtras } from '../lib/pokeapi.ts'

const names = new Map(pokemonData.map(p => [p.id, p.name]))
const number = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

// Página do Pokémon: altura, peso, lendário/mítico e cadeia de evolução clicável (dados da PokéAPI)
export default function PokemonEvolution({ pokemonId }: { pokemonId: number }) {
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; data: PokemonExtras | null }>({ status: 'loading', data: null })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading', data: null })
    getPokemonExtras(pokemonId)
      .then(data => { if (!cancelled) setState({ status: data ? 'ok' : 'error', data }) })
      .catch(() => { if (!cancelled) setState({ status: 'error', data: null }) })
    return () => { cancelled = true }
  }, [pokemonId])

  // Carregando ou sem PokéAPI: não mostra nada (a página continua como era)
  if (state.status !== 'ok' || !state.data) return null

  const { stages, facts } = state.data
  const known = stages.map(stage => stage.filter(s => names.has(s.id))).filter(s => s.length)

  return (
    <section aria-label="Dados e evoluções" className="mb-6 flex flex-col items-center gap-3">
      <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
        {facts.heightM != null && <span>Altura: {number(facts.heightM)} m</span>}
        {facts.weightKg != null && <span>Peso: {number(facts.weightKg)} kg</span>}
        {facts.legendary && <span className="font-semibold text-amber-700 dark:text-amber-300">Lendário</span>}
        {facts.mythical && <span className="font-semibold text-fuchsia-700 dark:text-fuchsia-300">Mítico</span>}
      </p>
      {known.length > 1 && (
        <ol aria-label="Cadeia de evolução" className="flex flex-wrap items-center justify-center gap-2">
          {known.map((stage, i) => (
            <Fragment key={i}>
              {i > 0 && <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">→</li>}
              <li className="flex flex-wrap justify-center gap-2">
                {stage.map(s => {
                  const current = s.id === pokemonId
                  return (
                    <Link
                      key={s.id} to={`/pokemon/${s.id}`} aria-current={current ? 'page' : undefined}
                      className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-[11px] font-medium transition-colors ${current
                        ? 'bg-violet-100 text-violet-800 ring-2 ring-violet-400 dark:bg-violet-500/20 dark:text-violet-200'
                        : 'text-gray-700 hover:bg-white/60 dark:text-gray-300 dark:hover:bg-white/10'}`}
                    >
                      <img src={PLACEHOLDER_URL(s.id)} alt="" loading="lazy" className="w-12 aspect-[63/88] object-contain rounded" />
                      {names.get(s.id)}
                    </Link>
                  )
                })}
              </li>
            </Fragment>
          ))}
        </ol>
      )}
      <p className="text-[10px] text-gray-400 dark:text-gray-500">Dados: PokéAPI</p>
    </section>
  )
}

import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { CollectionState } from '../hooks/useCollection.ts'
import { pokedexProgress, countBy, cardsPerMonth } from '../lib/stats'
import { LANGUAGES, RARITIES } from '../lib/cardLabels'

// Barra de progresso com o número escrito (não depende só da cor)
function Bar({ label, value, max, suffix }: { label: string; value: number; max: number; suffix?: string | number }) {
  const width = max ? Math.max(value > 0 ? 2 : 0, (value / max) * 100) : 0
  return (
    <li className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 truncate text-gray-700 dark:text-gray-300" title={label}>{label}</span>
      <span className="flex-1 h-2.5 rounded-full bg-gray-200 overflow-hidden dark:bg-white/10" aria-hidden="true">
        <span className="block h-full rounded-full bg-violet-500 dark:bg-violet-400" style={{ width: `${width}%` }} />
      </span>
      <span className="w-20 shrink-0 text-right tabular-nums text-gray-600 dark:text-gray-400">{suffix}</span>
    </li>
  )
}

const Card = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-xl card-por-do-sol px-4 py-3 flex flex-col gap-3">
    <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{title}</h3>
    {children}
  </div>
)

// Estatísticas da coleção: % da Pokédex (geral e por região), raridade, idioma e cartas por mês
export default function CollectionStats({ collection }: { collection: CollectionState }) {
  const stats = useMemo(() => {
    if (collection.status !== 'ok') return null
    const { items } = collection
    return {
      pokedex: pokedexProgress(items),
      rarity: countBy(items, 'rarity', RARITIES),
      language: countBy(items, 'language', LANGUAGES),
      months: cardsPerMonth(items),
    }
  }, [collection])

  if (collection.status === 'loading') return <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Calculando estatísticas…</p>
  if (!stats) return <p role="alert" className="text-sm text-red-500">Não foi possível carregar as estatísticas. {collection.message}</p>

  const { pokedex, rarity, language, months } = stats
  const rarityMax = Math.max(1, ...rarity.map(r => r.count))
  const languageMax = Math.max(1, ...language.map(l => l.count))
  const monthMax = Math.max(1, ...months.series.map(m => m.count))
  const monthTotal = months.series.reduce((s, m) => s + m.count, 0)

  return (
    <section className="w-full flex flex-col gap-3" aria-labelledby="estatisticas">
      <h2 id="estatisticas" className="text-sm font-medium text-gray-700 dark:text-gray-300">Estatísticas</h2>

      <Card title="Pokédex completa">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-violet-700 dark:text-violet-300">{pokedex.pct.toLocaleString('pt-BR')}%</span>
          <span className="text-sm text-gray-600 dark:text-gray-400">{pokedex.owned} de {pokedex.total} Pokémon</span>
        </div>
        <ul className="flex flex-col gap-1.5" aria-label="Progresso por região">
          {pokedex.regions.map(r => (
            <Bar key={r.region} label={r.region} value={r.owned} max={r.total} suffix={`${r.owned}/${r.total}`} />
          ))}
        </ul>
      </Card>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <Card title="Por raridade">
          <ul className="flex flex-col gap-1.5">
            {rarity.map(r => <Bar key={r.label} label={r.label} value={r.count} max={rarityMax} suffix={r.count} />)}
          </ul>
        </Card>
        <Card title="Por idioma">
          <ul className="flex flex-col gap-1.5">
            {language.map(l => <Bar key={l.label} label={l.label} value={l.count} max={languageMax} suffix={l.count} />)}
          </ul>
        </Card>
      </div>

      <Card title="Cartas adicionadas por mês">
        {/* Gráfico de colunas em CSS; os números ficam visíveis em cada coluna */}
        <ol className="flex items-end gap-1 h-36" aria-label="Cartas cadastradas na Pokédex nos últimos 12 meses">
          {months.series.map(m => (
            <li key={m.key} className="flex-1 min-w-0 h-full flex flex-col items-center gap-1" aria-label={`${m.label} de ${m.year}: ${m.count} ${m.count === 1 ? 'carta' : 'cartas'}`}>
              {/* Só a área das barras escala; número e mês ficam fora dela */}
              <span className="flex-1 w-full flex flex-col items-center justify-end">
                <span className="text-[10px] tabular-nums text-gray-600 dark:text-gray-400">{m.count || ''}</span>
                <span className="w-full max-w-8 rounded-t bg-violet-500 dark:bg-violet-400" style={{ height: `${(m.count / monthMax) * 80}%`, minHeight: m.count ? 3 : 0 }} />
              </span>
              <span className="text-[10px] text-gray-500 w-full text-center dark:text-gray-400">{m.label}</span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {monthTotal ? `${monthTotal} ${monthTotal === 1 ? 'carta' : 'cartas'} nos últimos 12 meses · recorde em um mês: ${months.best}.` : 'Nenhuma carta cadastrada nos últimos 12 meses.'}
          {' '}Conta as cartas da Pokédex (fichários não guardam a data).
        </p>
      </Card>
    </section>
  )
}

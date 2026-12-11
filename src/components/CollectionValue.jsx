import { useEffect, useState } from 'react'
import { getCardPrices, getRates, unitValue, formatBRL } from '../lib/prices'
import { cardThumb } from '../lib/images'

const TOP = 10

// Valor total da coleção (Pokédex + fichários + Excesso) e as cartas mais valiosas.
// collection: resultado de useCollection (carregado uma vez no perfil)
export default function CollectionValue({ collection }) {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    if (collection.status !== 'ok') {
      setState(collection.status === 'error' ? { status: 'error', message: collection.message } : { status: 'loading' })
      return
    }
    // Entram todas as cartas da Pokédex (as sem preço contam como "sem preço") e os espaços com id ou valor manual.
    // Sem tcgdex_id salvo, usa o id lido da imagem oficial (tcgdex_ref)
    const items = collection.items
      .filter(i => i.source === 'pokedex' || i.tcgdex_ref || i.manual_value_brl != null)
      .map(i => ({ ...i, tcgdex_id: i.tcgdex_ref }))
    let cancelled = false
    ;(async () => {
      try {
        const [map, rates] = await Promise.all([getCardPrices(items.map(i => i.tcgdex_id)), getRates()])
        const valued = items.map(i => ({ ...i, value: unitValue(i, map, rates) }))
        const priced = valued.filter(i => i.value != null)
        const total = priced.reduce((s, i) => s + i.value * i.quantity, 0)
        const semPreco = valued.length - priced.length
        const top = [...priced].sort((a, b) => b.value - a.value).slice(0, TOP)
        if (!cancelled) setState({ status: 'ok', total, semPreco, top, count: valued.length })
      } catch (err) {
        if (!cancelled) setState({ status: 'error', message: err.message })
      }
    })()
    return () => { cancelled = true }
  }, [collection])

  return (
    <section className="w-full flex flex-col gap-3" aria-labelledby="valor-colecao">
      <h2 id="valor-colecao" className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor da coleção</h2>
      {state.status === 'loading' && <p className="text-sm text-gray-500 dark:text-gray-400">Calculando…</p>}
      {state.status === 'error' && <p className="text-sm text-red-500">Não foi possível calcular o valor. {state.message}</p>}
      {state.status === 'ok' && (
        <>
          <div className="rounded-xl card-por-do-sol px-4 py-3">
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{formatBRL(state.total)}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Manual quando preenchido; senão preço de mercado (Cardmarket/TCGPlayer) convertido para R$.
              {state.semPreco > 0 && ` ${state.semPreco} carta(s) sem preço.`}
            </p>
          </div>
          {state.top.length > 0 ? (
            <ol className="flex flex-col gap-2">
              {state.top.map((item, idx) => (
                <li key={item.key} className="flex items-center gap-3 rounded-xl bg-white/60 dark:bg-white/5 px-3 py-2">
                  <span className="w-5 text-right text-sm font-bold text-gray-400 dark:text-gray-500">{idx + 1}</span>
                  {item.image_url
                    ? <img src={cardThumb(item.image_url, 40)} alt="" loading="lazy" className="w-10 h-14 rounded object-cover shrink-0" />
                    : <div className="w-10 h-14 rounded bg-gray-200 dark:bg-white/10 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate text-gray-900 dark:text-gray-100">{item.label}</p>
                    <p className="text-xs truncate text-gray-500 dark:text-gray-400">
                      {item.where}{item.collection && item.collection !== item.label ? ` · ${item.collection}` : ''}{item.quantity > 1 ? ` · ×${item.quantity}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{formatBRL(item.value)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {state.count ? 'Nenhuma carta com preço ainda.' : 'Nenhuma carta cadastrada ainda.'}
            </p>
          )}
        </>
      )}
    </section>
  )
}

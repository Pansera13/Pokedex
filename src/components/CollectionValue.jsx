import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { getCardPrices, getRates, unitValue, formatBRL, safeQuantity } from '../lib/prices'
import { INTERNAL_LABELS, isInternalName } from '../lib/ficharios'
import { cardThumb } from '../lib/images'
import pokemonData from '../data/pokemon.json'

const TOP = 10
const pokemonName = id => pokemonData.find(p => p.id === id)?.name

// Junta as cartas da Pokédex e os espaços de todos os fichários do usuário num formato só
async function loadItems(userId) {
  const [cardsRes, fichRes] = await Promise.all([
    supabase.from('cards').select('id, pokemon_id, image_url, collection, tcgdex_id, manual_value_brl').eq('user_id', userId),
    supabase.from('ficharios').select('id, name').eq('user_id', userId),
  ])
  if (cardsRes.error) throw cardsRes.error
  if (fichRes.error) throw fichRes.error

  const items = cardsRes.data.map(c => ({
    key: `c:${c.id}`, label: pokemonName(c.pokemon_id) ?? 'Carta', where: 'Pokédex', image_url: c.image_url,
    collection: c.collection, tcgdex_id: c.tcgdex_id, manual_value_brl: c.manual_value_brl, quantity: 1,
  }))

  const fichNames = new Map(fichRes.data.map(f => [f.id, isInternalName(f.name) ? (INTERNAL_LABELS[f.name] ?? 'Fichário') : f.name]))
  if (fichNames.size) {
    const { data: folhas, error } = await supabase.from('folhas').select('id, fichario_id, slots').in('fichario_id', [...fichNames.keys()])
    if (error) throw error
    for (const folha of folhas) {
      (folha.slots ?? []).forEach((sl, i) => {
        if (!sl || (!sl.tcgdex_id && sl.manual_value_brl == null)) return
        items.push({
          key: `f:${folha.id}:${i}`, label: pokemonName(sl.pokemon_id) ?? sl.collection ?? 'Carta',
          where: fichNames.get(folha.fichario_id), image_url: sl.image_url, collection: sl.collection,
          tcgdex_id: sl.tcgdex_id, manual_value_brl: sl.manual_value_brl, quantity: safeQuantity(sl.quantity),
        })
      })
    }
  }
  return items
}

// Valor total da coleção (Pokédex + fichários + Excesso) e as cartas mais valiosas
export default function CollectionValue({ userId }) {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      try {
        const items = await loadItems(userId)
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
  }, [userId])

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

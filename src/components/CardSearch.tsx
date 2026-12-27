import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { findCardsByName, findCardsByNumber, getCardDetails, parseCardNumber, fetchCardVariants } from '../lib/tcgdex'
import { addToWishlist } from '../lib/wishlist'
import { useAuth } from '../contexts/AuthContext'
import type { CardSearchTarget } from '../contexts/CardSearchTarget.tsx'
import type { CardInput, CardResult, CardVariant } from '../lib/tcgdex.ts'

type WishState = 'adding' | 'added' | 'duplicate' | 'error'

const MAX_RESULTS = 150
const WANT_LABEL: Record<WishState, string> = { adding: 'Adicionando…', added: '✓ Na lista de desejos', duplicate: 'Já está na lista', error: 'Erro, tente de novo' }

const stripZeros = (n: unknown) => String(n ?? '').replace(/^0+(?=\d)/, '')

// Destaca em vermelho a parte do número que bate com o que foi digitado
function CardNumber({ localId, total, query }: { localId: string; total: number | string | null; query: { number: string; total: number | null } }) {
  const mark = (value: string | number | null, wanted: string | number | null | undefined) =>
    wanted != null && stripZeros(value) === stripZeros(wanted)
      ? <span className="text-red-500">{value}</span>
      : value
  return (
    <>({mark(localId, query.number)}/{query.total != null ? mark(total, query.total) : mark(total ?? '?', query.number)})</>
  )
}

// Destaca em vermelho o trecho do nome que bate com o que foi digitado
function CardName({ name, search }: { name: string; search: string | null }) {
  const i = search ? name.toLowerCase().indexOf(search.toLowerCase()) : -1
  if (i < 0 || !search) return name
  return <>{name.slice(0, i)}<span className="text-red-500">{name.slice(i, i + search.length)}</span>{name.slice(i + search.length)}</>
}

// variant="floating": botão redondo no canto (celular) · variant="header": botão pequeno no cabeçalho (PC)
// target (opcional): { label, onChoose(prefill) } — substitui a ida para o cadastro da Pokédex
export default function CardSearch({ variant = 'floating', target = null }: { variant?: 'floating' | 'header'; target?: CardSearchTarget | null }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [results, setResults] = useState<CardResult[]>([])
  const [status, setStatus] = useState('idle') // idle | loading | done | error
  const [opening, setOpening] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [expandedCard, setExpandedCard] = useState<CardResult | null>(null)
  const [variants, setVariants] = useState<CardVariant<CardResult>[]>([])
  const [loadingVariants, setLoadingVariants] = useState(false)
  const { session } = useAuth()
  const [wished, setWished] = useState<Record<string, WishState>>({}) // { [card.id]: 'adding' | 'added' | 'duplicate' | 'error' }

  const query = parseCardNumber(text)
  const nameSearch = !query && text.trim().length >= 2 ? text.trim() : null

  useEffect(() => {
    if (!query && !nameSearch) { setResults([]); setStatus('idle'); return }
    let cancelled = false
    setStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const found = query ? await findCardsByNumber(query) : await findCardsByName(nameSearch as string)
        if (!cancelled) { setResults(found); setStatus('done') }
      } catch {
        if (!cancelled) setStatus('error')
      }
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query?.number, query?.total, nameSearch])

  async function expandCard(card: CardResult) {
    if (expandedCard?.id === card.id) { setExpandedCard(null); return }
    setExpandedCard(card)
    setVariants([])
    setLoadingVariants(true)
    try {
      setVariants(await fetchCardVariants(card))
    } finally {
      setLoadingVariants(false)
    }
  }

  const choose = async (variantCard: CardInput & { name?: string | null }) => {
    setOpening(variantCard.id)
    setNotice('')
    try {
      const prefill = await getCardDetails(variantCard)
      // A tela atual pode definir outro destino (ex.: o Excesso recebe a carta, mesmo sem ser de Pokémon)
      if (target) {
        setOpen(false)
        await target.onChoose(prefill)
        return
      }
      if (!prefill.pokemonId) {
        setNotice(`${variantCard.name} não é uma carta de Pokémon, então não entra na Pokédex.`)
        return
      }
      setOpen(false)
      navigate(`/pokemon/${prefill.pokemonId}`, { state: { prefill } })
    } catch {
      setNotice('Erro ao carregar a carta. Tente de novo.')
    } finally {
      setOpening(null)
    }
  }

  // "Quero essa": guarda a carta na lista de desejos (a mesma carta vale para todos os idiomas)
  async function want(card: CardResult) {
    setWished(w => ({ ...w, [card.id]: 'adding' }))
    try {
      const result = await addToWishlist(await getCardDetails(card))
      setWished(w => ({ ...w, [card.id]: result.error ? 'error' : result.duplicate ? 'duplicate' : 'added' }))
    } catch {
      setWished(w => ({ ...w, [card.id]: 'error' }))
    }
  }

  return (
    <>
      <button
        onClick={() => { setWished({}); setOpen(true) }}
        className={variant === 'header'
          ? 'shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors dark:bg-blue-500 dark:hover:bg-blue-600'
          : 'fixed bottom-5 right-5 z-40 flex items-center gap-2 px-5 py-3 rounded-full bg-blue-600 text-white font-semibold shadow-lg hover:bg-blue-700 active:scale-95 transition dark:bg-blue-500 dark:hover:bg-blue-600'}
      >
        🔎 Buscar carta
      </button>

      {/* Portal: o header tem backdrop-blur, que prende elementos fixed dentro dele */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex sm:items-center sm:justify-center sm:bg-black/50 sm:p-6" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <div className="flex flex-col w-full h-full bg-por-do-sol sm:max-w-2xl sm:h-[85vh] sm:rounded-2xl sm:overflow-hidden sm:shadow-2xl">
          <div className="superficie-vidro shadow-sm backdrop-blur-md px-4 py-3 flex items-center gap-3">
            <input
              autoFocus
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Nome ou número, ex: Pikachu ou 019/114"
              inputMode="text"
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
            />
            <button onClick={() => setOpen(false)} className="text-sm font-medium text-gray-500 dark:text-gray-400">Fechar</button>
          </div>

          {notice && <p className="mx-4 mt-3 text-sm bg-yellow-100 text-yellow-800 rounded-lg px-3 py-2">{notice}</p>}

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {status === 'idle' && <p className="text-center text-sm text-gray-500 py-8 dark:text-gray-400">Digite o nome da carta ou o número que fica no canto de baixo dela.</p>}
            {status === 'loading' && <p className="text-center text-sm text-gray-500 py-8 dark:text-gray-400">Procurando...</p>}
            {status === 'error' && <p className="text-center text-sm text-red-500 py-8">Erro ao buscar. Verifique a internet.</p>}
            {status === 'done' && results.length === 0 && <p className="text-center text-sm text-gray-500 py-8 dark:text-gray-400">Nenhuma carta encontrada.</p>}

            {status === 'done' && results.length > 0 && (
              <>
                <p className="text-xs text-gray-500 mb-2 dark:text-gray-400">
                  {results.length} {results.length === 1 ? 'carta' : 'cartas'}{results.length > MAX_RESULTS && ` (mostrando ${MAX_RESULTS}, ${query ? `digite o total para filtrar: ${text}/...` : 'digite mais do nome para filtrar'})`}
                </p>
                <ul className="flex flex-col gap-2">
                  {results.slice(0, MAX_RESULTS).map(card => (
                    <li key={card.id} className="superficie-vidro border border-white/70 rounded-xl overflow-hidden backdrop-blur-md dark:border-white/10">
                      <button
                        onClick={() => expandCard(card)}
                        disabled={!!opening}
                        className="w-full flex items-center gap-3 text-left p-2 disabled:opacity-60"
                      >
                        {card.image
                          ? <img src={`${card.image}/low.webp`} alt={card.name} loading="lazy" className="w-14 aspect-[63/88] object-contain rounded shrink-0" />
                          : <div className="w-14 aspect-[63/88] rounded bg-gray-100 shrink-0 flex items-center justify-center text-[9px] text-gray-400 dark:bg-white/5">sem imagem</div>}
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-gray-900 dark:text-gray-100">
                            <CardName name={card.name} search={nameSearch} /> {query ? <CardNumber localId={card.localId} total={card.total} query={query} /> : `(${card.localId}/${card.total ?? '?'})`}
                          </p>
                          {card.englishName && (
                            <p className="italic text-sm text-gray-700 dark:text-gray-300">
                              <CardName name={card.englishName} search={nameSearch} /> {query ? <CardNumber localId={card.localId} total={card.total} query={query} /> : `(${card.localId}/${card.total ?? '?'})`}
                            </p>
                          )}
                          <p className="text-xs text-gray-500 truncate dark:text-gray-400">{card.setName}</p>
                        </div>
                        <span className="text-gray-400 text-xs shrink-0 dark:text-gray-500">{expandedCard?.id === card.id ? '▲' : '▼'}</span>
                      </button>

                      {expandedCard?.id === card.id && (
                        <div className="border-t border-gray-100 dark:border-white/10 px-3 py-2">
                          {session && (
                            <button
                              type="button"
                              onClick={() => want(card)}
                              disabled={wished[card.id] === 'adding' || wished[card.id] === 'added' || wished[card.id] === 'duplicate'}
                              className="mb-2 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-semibold hover:bg-amber-200 transition-colors disabled:opacity-70 disabled:hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 dark:disabled:hover:bg-amber-500/15"
                            >
                              {WANT_LABEL[wished[card.id]] ?? '⭐ Quero essa'}
                            </button>
                          )}
                          <span role="status" className="sr-only">{wished[card.id] && wished[card.id] !== 'adding' ? WANT_LABEL[wished[card.id]] : ''}</span>
                          {loadingVariants ? (
                            <p className="text-xs text-gray-400 dark:text-gray-500">Buscando idiomas…</p>
                          ) : variants.length === 0 ? (
                            <p className="text-xs text-gray-400 dark:text-gray-500">Nenhum idioma disponível.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {variants.map(v => (
                                <button
                                  key={v.lang}
                                  onClick={() => choose(v.card)}
                                  disabled={!!opening}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50 text-xs font-medium text-gray-700 transition-colors disabled:opacity-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
                                >
                                  <span>{v.flag}</span>
                                  <span>{opening === v.card.id ? '…' : v.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

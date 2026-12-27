import { useState, useEffect, useRef } from 'react'
import type { PokedexCardRow } from '../components/CardList'
import type { CardFormData } from '../components/CardForm'
import type { CardDetails } from '../lib/tcgdex.ts'
import type { PriceMap, Rates } from '../lib/prices.ts'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { supabase, PLACEHOLDER_URL } from '../lib/supabase'
import CardList from '../components/CardList'
import PokemonEvolution from '../components/PokemonEvolution'
import CardForm from '../components/CardForm'
import ConfirmDialog from '../components/ConfirmDialog'
import { getCardPrices, getRates, unitValue, tcgdexRefOf } from '../lib/prices'
import { missingView } from '../lib/physicalCard'
import { useSession } from '../contexts/AuthContext'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { notifyCollectionChanged, keepIfSame } from '../lib/collectionEvents'

export default function PokemonDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const pokemonId = parseInt(id ?? '')
  const session = useSession()
  const userId = session.user.id
  const pokemon = pokemonData.find(p => p.id === pokemonId)

  const [cards, setCards] = useState<PokedexCardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingCard, setEditingCard] = useState<PokedexCardRow | null>(null)
  // Dados vindos do botão "Ler carta"
  const [prefill, setPrefill] = useState<Partial<CardDetails> | null>(null)

  useEffect(() => {
    if (!location.state?.prefill) return
    setPrefill(location.state.prefill)
    setEditingCard(null)
    setShowForm(true)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state])

  const [errorMsg, setErrorMsg] = useState('')
  const [values, setValues] = useState<Record<string, number | null>>({}) // { [card.id]: valor em R$ }

  // Valor de cada carta: o manual tem prioridade; senão o preço de mercado da TCGdex em R$
  const valueKey = cards.map(c => `${c.id}:${tcgdexRefOf(c)}:${c.manual_value_brl}`).join('|')
  useEffect(() => {
    if (!cards.length) { setValues({}); return }
    let cancelled = false
    const priced = cards.map(c => ({ ...c, tcgdex_id: tcgdexRefOf(c) }))
    const apply = (map: PriceMap, rates: Rates | null) => {
      if (!cancelled) setValues(Object.fromEntries(priced.map(c => [c.id, unitValue(c, map, rates)])))
    }
    Promise.all([getCardPrices(priced.map(c => c.tcgdex_id)), getRates()])
      .then(([map, rates]) => apply(map, rates)).catch(() => apply(new Map(), null))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula quando ids/valores mudam
  }, [valueKey])
  const [pendingDelete, setPendingDelete] = useState<PokedexCardRow | null>(null) // carta aguardando confirmação de exclusão
  const [deleting, setDeleting] = useState(false)
  const [featuring, setFeaturing] = useState(false) // troca de destaque (duas gravações seguidas)

  function flash(msg: string) {
    setErrorMsg(msg)
    setTimeout(() => setErrorMsg(''), 5000)
  }

  // silent: releitura automática (falha de rede não mostra aviso a cada 15 s)
  // Só a leitura mais recente vale: uma releitura antiga não sobrescreve o resultado de depois de salvar
  const loadSeq = useRef(0)
  const loadCards = async ({ silent = false, isStale = (): boolean => false } = {}) => {
    const n = ++loadSeq.current
    // View privada (com o preço pago); sem ela, a tabela. Filtra pelo dono: o banco também deixa ler cartas de perfis públicos
    const result = await supabase.from('my_physical_cards').select('*')
      .eq('user_id', userId).eq('pokemon_id', pokemonId).order('created_at', { ascending: true })
    const { data, error } = missingView(result.error)
      ? await supabase.from('cards').select('*').eq('user_id', userId).eq('pokemon_id', pokemonId).order('created_at', { ascending: true })
      : result
    if (n !== loadSeq.current || isStale()) return
    if (error) { if (!silent) flash(`Não foi possível carregar as cartas. ${error.message}`) }
    else setCards(prev => keepIfSame(prev, (data ?? []) as PokedexCardRow[]))
    setLoading(false)
  }

  useEffect(() => { loadCards() }, [pokemonId, userId])
  // Relê a cada 15 s; parado com o formulário aberto ou durante uma exclusão
  useAutoRefresh(({ isStale }) => loadCards({ silent: true, isStale }), {
    key: `${userId}:${pokemonId}`,
    paused: showForm || !!pendingDelete || deleting || featuring,
  })

  // Depois de gravar: relê esta tela e avisa as outras abertas (galeria, perfil, sets)
  const afterWrite = () => {
    loadCards()
    notifyCollectionChanged()
  }

  // Devolve a mensagem de erro (o formulário continua aberto) ou null quando salvou
  const handleSave = async (formData: CardFormData, cardId: string | undefined) => {
    const { data, error } = cardId
      ? await supabase.from('cards').update(formData).eq('id', cardId).select('id')
      : await supabase.from('cards').insert({
          ...formData,
          pokemon_id: pokemonId,
          is_featured: cards.length === 0,
        }).select('id')
    if (error?.code === 'PGRST204') return 'O banco ainda não foi atualizado para registrar os dados da carta física.'
    if (error || !data?.length) return error?.message ?? 'O banco não confirmou a gravação.'
    setShowForm(false)
    setEditingCard(null)
    setPrefill(null)
    afterWrite()
    return null
  }

  const handleSetFeatured = async (cardId: string) => {
    setFeaturing(true) // a releitura não mostra o Pokémon sem destaque entre as duas gravações
    try { await swapFeatured(cardId) } finally { setFeaturing(false) }
  }

  const swapFeatured = async (cardId: string) => {
    const previous = cards.find(c => c.is_featured)
    const { error: clearErr } = await supabase.from('cards').update({ is_featured: false }).eq('pokemon_id', pokemonId)
    if (clearErr) { flash(`Não foi possível trocar o destaque. ${clearErr.message}`); return }
    const { data, error } = await supabase.from('cards').update({ is_featured: true }).eq('id', cardId).select('id')
    if (error || !data?.length) {
      // Não deixa o Pokémon sem carta destaque (ele perderia a imagem na Pokédex)
      if (previous) await supabase.from('cards').update({ is_featured: true }).eq('id', previous.id)
      flash(`Não foi possível trocar o destaque. ${error?.message ?? ''}`)
    }
    afterWrite()
  }

  const handleDelete = async () => {
    const card = pendingDelete
    if (!card) return
    setDeleting(true)
    // Apaga a linha primeiro: se falhar, a imagem continua válida
    const { data, error } = await supabase.from('cards').delete().eq('id', card.id).select('id')
    if (error || !data?.length) {
      setDeleting(false)
      flash(`Não foi possível excluir a carta. ${error?.message ?? ''}`)
      return
    }
    const path = card.image_url?.match(/\/card-images\/([^?]+)/)?.[1]
    if (path) {
      const { error: storageErr } = await supabase.storage.from('card-images').remove([path])
      if (storageErr) console.warn('Imagem da carta não removida do Storage:', storageErr.message)
    }
    if (card.is_featured) {
      const remaining = cards.filter(c => c.id !== card.id)
      if (remaining.length > 0) {
        const latest = remaining[remaining.length - 1]
        const { error: featErr } = await supabase.from('cards').update({ is_featured: true }).eq('id', latest.id)
        if (featErr) flash(`Carta excluída, mas não foi possível escolher outra como destaque. ${featErr.message}`)
      }
    }
    setDeleting(false)
    setPendingDelete(null)
    afterWrite()
  }

  if (!pokemon) {
    return (
      <div className="min-h-full flex items-center justify-center text-gray-400 bg-por-do-sol dark:text-gray-500">
        Pokemon não encontrado.
      </div>
    )
  }

  return (
    <div className="min-h-full bg-por-do-sol">
      <header className="sticky top-0 z-20 superficie-vidro border-b border-gray-200 shadow-sm backdrop-blur-md dark:border-white/15">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors dark:text-gray-400 dark:hover:text-gray-100"
          >
            ← Voltar
          </button>
          <div className="ml-1">
            <span className="font-bold text-gray-900 dark:text-gray-100">{pokemon.name}</span>
            <span className="text-sm text-gray-400 ml-2 dark:text-gray-500">
              #{String(pokemon.id).padStart(4, '0')} · {pokemon.region}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex justify-center mb-6">
          <img
            src={PLACEHOLDER_URL(pokemon.id)}
            alt={pokemon.name}
            className="w-44 rounded-2xl shadow-md"
          />
        </div>
        <PokemonEvolution key={pokemon.id} pokemonId={pokemon.id} />

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
            Cartas registradas
            <span className="text-sm text-gray-400 font-normal ml-2 dark:text-gray-500">({cards.length})</span>
          </h2>
          <button
            onClick={() => { setEditingCard(null); setPrefill(null); setShowForm(true) }}
            className="px-4 py-1.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            + Adicionar carta
          </button>
        </div>

        {loading ? (
          <div className="text-center py-8 text-gray-400 text-sm dark:text-gray-500">Carregando...</div>
        ) : (
          <CardList
            cards={cards}
            onSetFeatured={handleSetFeatured}
            onEdit={(card) => { setEditingCard(card); setShowForm(true) }}
            onDelete={card => setPendingDelete(card)}
            values={values}
          />
        )}
      </div>

      {showForm && (
        <CardForm
          pokemon={pokemon}
          card={editingCard}
          initial={prefill}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditingCard(null); setPrefill(null) }}
        />
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        danger
        title={`Excluir esta carta de ${pokemon.name}?`}
        message="A carta e a imagem enviada serão apagadas. Isso não pode ser desfeito."
        confirmLabel="Excluir carta"
        busy={deleting}
        busyLabel="Excluindo…"
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
      {errorMsg && (
        <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-red-600 text-white text-sm shadow-lg dark:bg-red-500">{errorMsg}</div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { supabase, PLACEHOLDER_URL } from '../lib/supabase'
import ThemeToggle from '../components/ThemeToggle'
import CardList from '../components/CardList'
import CardForm from '../components/CardForm'

export default function PokemonDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const pokemonId = parseInt(id)
  const pokemon = pokemonData.find(p => p.id === pokemonId)

  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingCard, setEditingCard] = useState(null)
  // Dados vindos do botão "Ler carta"
  const [prefill, setPrefill] = useState(null)

  useEffect(() => {
    if (!location.state?.prefill) return
    setPrefill(location.state.prefill)
    setEditingCard(null)
    setShowForm(true)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state])

  const loadCards = async () => {
    const { data } = await supabase
      .from('cards')
      .select('*')
      .eq('pokemon_id', pokemonId)
      .order('created_at', { ascending: true })
    setCards(data ?? [])
    setLoading(false)
  }

  useEffect(() => { loadCards() }, [pokemonId])

  const handleSave = async (formData, cardId) => {
    if (cardId) {
      await supabase.from('cards').update(formData).eq('id', cardId)
    } else {
      const isFirst = cards.length === 0
      await supabase.from('cards').insert({
        ...formData,
        pokemon_id: pokemonId,
        is_featured: isFirst,
      })
    }
    setShowForm(false)
    setEditingCard(null)
    setPrefill(null)
    loadCards()
  }

  const handleSetFeatured = async (cardId) => {
    await supabase.from('cards').update({ is_featured: false }).eq('pokemon_id', pokemonId)
    await supabase.from('cards').update({ is_featured: true }).eq('id', cardId)
    loadCards()
  }

  const handleDelete = async (card) => {
    if (!confirm(`Excluir esta carta de ${pokemon?.name}?`)) return
    if (card.image_url) {
      const match = card.image_url.match(/\/card-images\/(.+)$/)
      if (match) await supabase.storage.from('card-images').remove([match[1]])
    }
    await supabase.from('cards').delete().eq('id', card.id)
    if (card.is_featured) {
      const remaining = cards.filter(c => c.id !== card.id)
      if (remaining.length > 0) {
        const latest = remaining[remaining.length - 1]
        await supabase.from('cards').update({ is_featured: true }).eq('id', latest.id)
      }
    }
    loadCards()
  }

  if (!pokemon) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400 bg-por-do-sol dark:text-gray-500">
        Pokemon não encontrado.
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-por-do-sol">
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
          <ThemeToggle size="sm" className="ml-auto" />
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
            onDelete={handleDelete}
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
    </div>
  )
}

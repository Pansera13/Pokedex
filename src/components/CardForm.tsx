import { useEffect, useState, useRef } from 'react'
import type { Database } from '../types/database.ts'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import CardZoomViewer from './CardZoomViewer'
import { recognizeCard } from '../lib/cardOcr'
import { getCardDetails } from '../lib/tcgdex'
import { getCardPrices, getRates, marketBrl, formatBRL, tcgdexRefOf } from '../lib/prices'
import { PhysicalFields, usePhysicalCard } from './PhysicalCard'
import { LANGUAGES, RARITIES } from '../lib/cardLabels'
import type { ChangeEvent, FormEvent } from 'react'
import type { CardDetails } from '../lib/tcgdex.ts'
import type { PokedexCardRow } from './CardList'

// Colunas de cards que o formulário grava (os números da carta física já saem convertidos de usePhysicalCard)
export type CardFormData = Database['public']['Tables']['cards']['Update']


export default function CardForm({ pokemon, card, initial, onSave, onCancel }: {
  pokemon: { id: number; name: string }; card?: PokedexCardRow | null; initial?: Partial<CardDetails> | null
  onSave: (data: CardFormData, cardId: string | undefined) => Promise<string | null | undefined>; onCancel: () => void
}) {
  const { session } = useAuth()
  const [collection, setCollection] = useState(card?.collection ?? initial?.collection ?? '')
  const [language, setLanguage] = useState(card?.language ?? initial?.language ?? '')
  const [rarity, setRarity] = useState(card?.rarity ?? initial?.rarity ?? '')
  const [notes, setNotes] = useState(card?.notes ?? initial?.notes ?? '')
  const [imageUrl, setImageUrl] = useState(card?.image_url ?? initial?.image_url ?? '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [zoomOpen, setZoomOpen] = useState(false)
  const physical = usePhysicalCard(card)
  const [tcgdexId, setTcgdexId] = useState(tcgdexRefOf(card) ?? initial?.tcgdexId ?? null)
  const [manualValue, setManualValue] = useState(card?.manual_value_brl != null ? String(card.manual_value_brl) : '')
  const [reading, setReading] = useState('') // '' | 'lendo' | 'ok' | 'falhou'
  const [marketPrice, setMarketPrice] = useState<number | null>(null)

  // Preço de mercado (R$) da carta reconhecida, quando houver id da TCGdex
  useEffect(() => {
    setMarketPrice(null)
    if (!tcgdexId) return
    let cancelled = false
    Promise.all([getCardPrices([tcgdexId]), getRates()]).then(([map, rates]) => {
      if (!cancelled) setMarketPrice(marketBrl(map.get(tcgdexId), rates))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [tcgdexId])

  // Lê a foto enviada e, se reconhecer a carta na TCGdex, preenche os campos
  // Cada leitura ganha um número: se outra foto for enviada (ou o formulário fechar), a resposta antiga é ignorada
  const readSeq = useRef(0)
  useEffect(() => () => { readSeq.current++ }, [])
  async function readCard(file: File) {
    const seq = ++readSeq.current
    setReading('lendo')
    setTcgdexId(null) // foto nova: o id da carta anterior não vale mais
    try {
      const { candidates } = await recognizeCard(file)
      if (seq !== readSeq.current) return
      const found = candidates[0]
      if (!found) { setReading('falhou'); return }
      const d = await getCardDetails(found)
      if (seq !== readSeq.current) return
      if (d.collection) setCollection(d.collection)
      if (d.language) setLanguage(d.language)
      if (d.rarity) setRarity(d.rarity)
      if (d.notes) setNotes((n: string) => n || d.notes)
      setTcgdexId(d.tcgdexId ?? found.id)
      setReading('ok')
    } catch {
      if (seq === readSeq.current) setReading('falhou')
    }
  }
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setSaveError('')
    try {
      const ext = file.name.split('.').pop()
      const userId = session?.user?.id
      const path = `${userId}/${pokemon.id}/${Date.now()}.${ext}`
      const { error } = await supabase.storage
        .from('card-images')
        .upload(path, file, { upsert: true })
      if (error) setSaveError(`Erro no upload: ${error.message}`)
      else {
        setImageUrl(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/card-images/${path}`)
        readCard(file) // não bloqueia: o usuário já pode preencher enquanto lê
      }
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (manualValue !== '' && !(Number(manualValue) >= 0 && Number(manualValue) <= 100000)) { setSaveError('Informe um valor entre R$ 0 e R$ 100.000 (ex: 12,50).'); return }
    setSaving(true)
    setSaveError('')
    const err = await onSave(
      {
        ...physical.data,
        collection: collection || null,
        language: language || null,
        rarity: rarity || null,
        notes: notes || null,
        image_url: imageUrl || null,
        tcgdex_id: tcgdexId || null,
        manual_value_brl: manualValue === '' ? null : Math.round(Number(manualValue) * 100) / 100,
      } as CardFormData,
      card?.id
    )
    setSaving(false)
    if (err) setSaveError(`Não foi possível salvar. ${err}`)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="card-por-do-sol rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white/80 px-6 pt-6 pb-4 border-b border-gray-100 dark:bg-[#151829]/90 backdrop-blur dark:border-white/10">
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {card ? 'Editar carta' : 'Adicionar carta'} — {pokemon.name}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 flex flex-col gap-4">
          {/* Image upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2 dark:text-gray-300">Imagem da carta</label>
            {imageUrl && (
              <button type="button" onClick={() => setZoomOpen(true)} title="Ver de perto" aria-label="Ver a carta de perto"
                className="block w-32 mb-3 rounded-lg shadow-sm overflow-hidden cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-violet-400">
                <img src={imageUrl} alt="Preview" className="w-full" />
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/10"
              >
                {uploading ? 'Enviando...' : imageUrl ? 'Trocar imagem' : 'Selecionar imagem'}
              </button>
              {imageUrl && (
                <button type="button" onClick={() => setZoomOpen(true)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/10">
                  🔍 Ampliar
                </button>
              )}
            </div>
            {reading === 'lendo' && <p role="status" className="mt-2 text-xs text-gray-500 dark:text-gray-400">🔍 Lendo carta…</p>}
            {reading === 'ok' && <p role="status" className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">✓ Carta reconhecida: campos preenchidos. Confira antes de salvar.</p>}
            {reading === 'falhou' && <p role="status" className="mt-2 text-xs text-amber-600 dark:text-amber-400">Não reconhecemos a carta. Preencha os campos manualmente.</p>}
            {zoomOpen && imageUrl && <CardZoomViewer src={imageUrl} alt={`Carta de ${pokemon.name}`} onClose={() => setZoomOpen(false)} />}
          </div>

          {/* Collection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Coleção</label>
            <input
              type="text"
              value={collection}
              onChange={e => setCollection(e.target.value)}
              placeholder="ex: Base Set, Scarlet & Violet..."
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
            />
          </div>

          {/* Language */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Idioma</label>
            <select
              value={language}
              onChange={e => setLanguage(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
            >
              <option value="">Selecionar...</option>
              {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </div>

          {/* Rarity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Raridade</label>
            <select
              value={rarity}
              onChange={e => setRarity(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
            >
              <option value="">Selecionar...</option>
              {RARITIES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Notas</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Observações sobre a carta..."
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
            />
          </div>

          {/* Valor */}
          <div>
            <label htmlFor="card-value" className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Valor (R$)</label>
            <input id="card-value" type="number" min="0" max="100000" step="0.01" inputMode="decimal" value={manualValue} onChange={e => setManualValue(e.target.value)}
              placeholder={marketPrice != null ? `Mercado: ${formatBRL(marketPrice)}` : 'Opcional'}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {marketPrice != null ? `Preço de mercado: ${formatBRL(marketPrice)} (Cardmarket). Deixe vazio para usar esse valor.` : 'Sem preço de mercado: informe o valor manualmente se quiser.'}
            </p>
          </div>

          <PhysicalFields physical={physical} current={manualValue === '' ? marketPrice : Number(manualValue)} reference={{ tcgdexId, language }} />
          {saveError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{saveError}</p>}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || uploading || reading === 'lendo'}
              className="flex-1 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2 border border-gray-200 text-gray-600 font-semibold rounded-lg hover:bg-gray-50 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

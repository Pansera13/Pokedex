import { useState, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

const LANGUAGES = [
  { value: 'JA', label: 'Japonês' },
  { value: 'PT_BR', label: 'PT-BR' },
  { value: 'KO', label: 'Coreano' },
  { value: 'EN', label: 'Inglês' },
  { value: 'OTHER', label: 'Outro' },
]

const RARITIES = [
  { value: 'COMMON', label: 'Comum' },
  { value: 'UNCOMMON', label: 'Incomum' },
  { value: 'RARE', label: 'Rara' },
  { value: 'HOLO_RARE', label: 'Rara Holo' },
  { value: 'ULTRA_RARE', label: 'Ultra Rara' },
  { value: 'SECRET_RARE', label: 'Rara Secreta' },
]

export default function CardForm({ pokemon, card, initial, onSave, onCancel }) {
  const { session } = useAuth()
  const [collection, setCollection] = useState(card?.collection ?? initial?.collection ?? '')
  const [language, setLanguage] = useState(card?.language ?? initial?.language ?? '')
  const [rarity, setRarity] = useState(card?.rarity ?? initial?.rarity ?? '')
  const [notes, setNotes] = useState(card?.notes ?? initial?.notes ?? '')
  const [imageUrl, setImageUrl] = useState(card?.image_url ?? initial?.image_url ?? '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const fileRef = useRef(null)

  const handleFileChange = async (e) => {
    const file = e.target.files[0]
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
      else setImageUrl(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/card-images/${path}`)
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setSaveError('')
    const err = await onSave(
      {
        collection: collection || null,
        language: language || null,
        rarity: rarity || null,
        notes: notes || null,
        image_url: imageUrl || null,
      },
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
              <img src={imageUrl} alt="Preview" className="w-32 rounded-lg mb-3 shadow-sm" />
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/10"
            >
              {uploading ? 'Enviando...' : imageUrl ? 'Trocar imagem' : 'Selecionar imagem'}
            </button>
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

          {saveError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{saveError}</p>}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || uploading}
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

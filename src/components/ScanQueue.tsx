import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { saveBatch } from '../lib/batchSave'
import type { BatchDestination, BatchResult } from '../lib/batchSave.ts'
import type { BatchItem } from '../lib/batchPlacement.ts'

// Carta na fila do scanner em lote
export type QueueItem = BatchItem & { quantity: number }

const INTERNAL_NAME_PATTERN = '\\_\\_%'
const MAX_QUANTITY = 99

// 'pokedex' | 'excesso' | 'fichario:<id>' ↔ destino de saveBatch
const toDestination = (value: string): BatchDestination => (value.startsWith('fichario:') ? { kind: 'fichario', id: value.slice(9) } : { kind: value === 'excesso' ? 'excesso' : 'pokedex' })
const destinationValue = (d: BatchDestination | null | undefined) => (d?.kind === 'fichario' ? `fichario:${d.id}` : d?.kind ?? 'pokedex')

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const clampQuantity = (v: unknown) => Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(Number(v)) || 1))

function summaryOf(result: BatchResult, items: QueueItem[]): string {
  const nameOf = (key: string) => items.find(i => i.key === key)?.card.name ?? 'Carta'
  const parts = [`${plural(result.savedKeys.length, 'salva', 'salvas')} de ${items.length}`]
  if (result.movedToExcess) parts.push(`${plural(result.movedToExcess, 'cópia de Treinador/Energia foi', 'cópias de Treinador/Energia foram')} para o Excesso`)
  if (result.cappedKeys.length) parts.push(`no máximo de 99 no Excesso (o resto não entrou): ${result.cappedKeys.map(nameOf).join(', ')}`)
  if (result.failed.length) {
    const names = result.failed.map(f => (f.remaining ? `${nameOf(f.key)} (faltaram ${f.remaining})` : nameOf(f.key))).join(', ')
    parts.push(`não deu certo: ${names} (${result.failed[0].message})`)
  }
  return parts.join(' · ')
}

// Texto livre enquanto digita (dá para apagar e escrever 5); vale 1–99 ao sair do campo
function QuantityInput({ value, label, disabled, onChange }: { value: number; label: string; disabled?: boolean; onChange: (q: number) => void }) {
  const [text, setText] = useState(String(value))
  const [prev, setPrev] = useState(value)
  if (prev !== value) { setPrev(value); setText(String(value)) }
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_QUANTITY}
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={() => { const q = clampQuantity(text); setText(String(q)); if (q !== value) onChange(q) }}
      disabled={disabled}
      aria-label={label}
      className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100"
    />
  )
}

// Fila do scanner em lote: corrigir, remover, quantidade, destino e "Salvar todas"
// saving fica no scanner: enquanto salva, não dá para voltar à câmera nem fechar (evita salvar duas vezes)
export default function ScanQueue({ items, defaultDestination, onQuantity, onRemove, onCorrect, onSaved, onBack, saving, onSavingChange }: {
  items: QueueItem[]; defaultDestination?: BatchDestination | null; onQuantity: (key: string, quantity: number) => void
  onRemove: (key: string) => void; onCorrect: (item: QueueItem) => void; onSaved: (result: BatchResult) => void
  onBack: () => void; saving: boolean; onSavingChange: (saving: boolean) => void
}) {
  const { session } = useAuth()
  const userId = session?.user?.id
  const [destination, setDestination] = useState(() => destinationValue(defaultDestination))
  const [binders, setBinders] = useState<{ id: string; name: string }[]>([])
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null) // { text, isError }

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase.from('ficharios').select('id, name').eq('user_id', userId).not('name', 'like', INTERNAL_NAME_PATTERN)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setMessage({ text: `Não foi possível carregar seus fichários. ${error.message}`, isError: true })
        else setBinders(data ?? [])
      })
    return () => { cancelled = true }
  }, [userId])

  const toPokedex = destination === 'pokedex'
  const withoutPokemon = toPokedex ? items.filter(i => !i.card.pokemonId).length : 0
  const copies = items.reduce((sum, i) => sum + i.quantity, 0)

  async function handleSaveAll() {
    if (!userId || !items.length || saving) return
    onSavingChange(true)
    setMessage(null)
    const batch = items
    try {
      const result = await saveBatch(userId, toDestination(destination), batch)
      onSaved(result)
      setMessage({ text: summaryOf(result, batch), isError: result.failed.length > 0 })
    } catch (err) {
      setMessage({ text: `Não foi possível salvar. ${(err as Error)?.message ?? ''}`.trim(), isError: true })
    } finally {
      onSavingChange(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto flex flex-col bg-white dark:bg-[#151829]">
      <div className="sticky top-0 z-10 bg-white/90 dark:bg-[#151829]/90 backdrop-blur px-3 pt-4 pb-3 border-b border-gray-100 dark:border-white/10 space-y-2">
        <div className="flex items-center gap-2">
          <button onClick={onBack} disabled={saving} className="disabled:opacity-50 px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 dark:border-white/15 dark:text-gray-300 shrink-0">← Câmera</button>
          <h2 className="flex-1 text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">
            Fila: {plural(items.length, 'carta', 'cartas')}{copies !== items.length && ` (${plural(copies, 'cópia', 'cópias')})`}
          </h2>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <span className="shrink-0">Salvar em</span>
          <select
            value={destination}
            onChange={e => setDestination(e.target.value)}
            disabled={saving}
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2 py-2 text-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100"
          >
            <option value="pokedex">Pokédex</option>
            <option value="excesso">Excesso</option>
            {binders.map(b => <option key={b.id} value={`fichario:${b.id}`}>Fichário: {b.name}</option>)}
            {destination.startsWith('fichario:') && !binders.some(b => `fichario:${b.id}` === destination) && (
              <option value={destination}>Este fichário</option>
            )}
          </select>
        </label>
        {withoutPokemon > 0 && (
          <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5 dark:text-amber-300 dark:bg-amber-500/10">
            {plural(withoutPokemon, 'carta sem Pokémon (Treinador/Energia) vai', 'cartas sem Pokémon (Treinador/Energia) vão')} para o Excesso.
          </p>
        )}
        {message && (
          <p role={message.isError ? 'alert' : 'status'} className={`text-xs rounded-lg px-2 py-1.5 ${message.isError ? 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-500/10' : 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10'}`}>
            {message.text}
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <p className="flex-1 flex items-center justify-center p-6 text-sm text-gray-400 dark:text-gray-500 text-center">A fila está vazia. Volte à câmera para escanear mais cartas.</p>
      ) : (
        <ul className="p-3 flex flex-col gap-2">
          {items.map(item => {
            const c = item.card
            const noPokemon = toPokedex && !c.pokemonId
            return (
              <li key={item.key} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-white/10 px-3 py-2">
                {c.image_url
                  ? <img src={c.image_url} alt="" loading="lazy" className="w-10 aspect-[63/88] object-contain rounded shrink-0" />
                  : <div className="w-10 aspect-[63/88] rounded bg-gray-100 dark:bg-white/5 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 leading-tight truncate">{c.name ?? 'Carta'}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                    {[c.setName ?? c.collection, c.localId && `${c.localId}/${c.total ?? '?'}`, c.language].filter(Boolean).join(' · ')}
                  </p>
                  {noPokemon && <p className="text-[11px] text-amber-600 dark:text-amber-400">→ Excesso</p>}
                </div>
                <QuantityInput value={item.quantity} label={`Quantidade de ${c.name ?? 'carta'}`} disabled={saving} onChange={q => onQuantity(item.key, q)} />
                <div className="flex flex-col shrink-0">
                  <button onClick={() => onCorrect(item)} disabled={saving} aria-label={`Corrigir ${c.name ?? 'carta'}`} className="px-2 py-1.5 text-xs text-violet-600 dark:text-violet-400 font-medium disabled:opacity-50">Corrigir</button>
                  <button onClick={() => onRemove(item.key)} disabled={saving} aria-label={`Remover ${c.name ?? 'carta'}`} className="px-2 py-1.5 text-xs text-red-600 dark:text-red-400 font-medium disabled:opacity-50">Remover</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <div className="sticky bottom-0 p-3 bg-white/90 dark:bg-[#151829]/90 backdrop-blur border-t border-gray-100 dark:border-white/10">
        <button
          onClick={handleSaveAll}
          disabled={saving || !items.length || !userId}
          className="w-full py-3 rounded-xl bg-violet-600 text-white font-semibold text-sm hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500"
        >
          {saving ? 'Salvando…' : `Salvar todas (${copies})`}
        </button>
      </div>
    </div>
  )
}

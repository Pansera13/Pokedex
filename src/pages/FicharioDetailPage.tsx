import { copyPublicLink } from '../lib/publicLink'
import type { Mode } from '../hooks/useMode.ts'
import type { FilteredSlot } from '../lib/slotFilters.ts'
import type { KeyboardEvent } from 'react'
import type { CardDetails } from '../lib/tcgdex.ts'
import { asJson, slotsOf, toRow } from '../lib/ficharios'
import type { ChangeEvent, FormEvent } from 'react'
import type { Reservation, Slot, SlotList } from '../types/binder.ts'
import type { CardInput, CardResult, CardVariant } from '../lib/tcgdex.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, PLACEHOLDER_URL } from '../lib/supabase'
import { reservedLabel } from '../lib/binderTemplates'
import CameraScanner from '../components/CameraScanner'
import CardZoomViewer from '../components/CardZoomViewer'
import { recognizeCard } from '../lib/cardOcr'
import { getCardPrices, getRates, marketBrl, formatBRL, totalValue, tcgdexRefOf } from '../lib/prices'
import Binder, { BinderPage, EmptyPocket, binderChromeH, binderChromeW, contentBox } from '../components/Binder'
import { useAuth } from '../contexts/AuthContext'
import ConfirmDialog from '../components/ConfirmDialog'
import LikeButton from '../components/LikeButton'
import ExportMenu from '../components/ExportMenu'
import DuplicateFormatDialog from '../components/DuplicateFormatDialog'
import MoveCardDialog from '../components/MoveCardDialog'
import MoveDropPanel from '../components/MoveDropPanel'
import { useMoveDestinations } from '../hooks/useMoveDestinations'
import { CommentsButton } from '../components/Comments'
import { useFicharioVisibility } from '../hooks/useFicharioVisibility'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { keepIfSame, notifyCollectionChanged } from '../lib/collectionEvents'
import { useExcessFilters } from '../components/useExcessFilters'
import { loadBinderPages } from '../lib/binderPages'
import { GradeBadge, PhysicalFields, usePhysicalCard } from '../components/PhysicalCard'
import { pageUpdate } from '../lib/physicalCard'
import { POKEDEX_EXTRA, deleteFichario, EXCESSO, INTERNAL_LABELS, isInternalName } from '../lib/ficharios'
import pokemonData from '../data/pokemon.json'
import { useRegisterCardSearchTarget } from '../contexts/CardSearchTarget'
import { findCardsByName, findCardsByNumber, parseCardNumber, getCardDetails, fetchCardVariants } from '../lib/tcgdex'
import { LANGUAGES, RARITIES } from '../lib/cardLabels'

const CARD_RATIO = 88 / 63
const HAS_CAMERA = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
const GAP = 8
const MAX_QUANTITY = 99
const pokemonById = new Map(pokemonData.map(p => [p.id, p.name]))
const pokemonByName = new Map(pokemonData.map(p => [p.name.toLowerCase(), p.id]))
// Opções do campo Pokémon do Excesso, montadas uma vez só
const POKEMON_OPTIONS = pokemonData.map(p => <option key={p.id} value={p.name} />)
const CARD_MAX_H = 211 // 5.59cm em px — proporção real da carta (63×88mm)


type BinderFolha = { id: string; position: number; slots: SlotList; purchasesEnabled?: boolean }
type Fichario = { id: string; user_id: string; name: string; is_public: boolean; cols: number; rows: number }

function makeSlot(): Slot {
  return { occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null }
}
function makeSlots(cols: number, rows: number): SlotList {
  return Array.from({ length: cols * rows }, makeSlot)
}

// Caminho do arquivo no bucket slot-images (sem o "?v=" usado para furar o cache do navegador)
const slotImagePath = (url: string | null | undefined) => url?.match(/\/slot-images\/([^?]+)/)?.[1] ?? null

// Espaço reservado por um modelo: carta oficial do set ou carta genérica do Pokémon
const reservedImage = (r: Reservation | undefined) => r?.image_url || (r?.pokemon_id ? PLACEHOLDER_URL(r.pokemon_id) : null)
// Carta do set reservada → formato que getCardDetails espera (imagem base e idioma vêm da URL da TCGdex)
function reservedCard(r: Reservation) {
  const image = r.image_url?.replace(/\/high\.webp$/, '') ?? null
  return { id: r.tcgdex_id ?? '', name: r.name, localId: r.number, total: r.total ?? null, image, lang: image?.match(/tcgdex\.net\/([a-z-]+)\//)?.[1] ?? 'en' }
}

function toRC(idx: number, cols: number): [number, number] { return [Math.floor(idx / cols), idx % cols] }

type Rect = { minR: number; minC: number; maxR: number; maxC: number }
function validateRect(selected: number[], cols: number): ({ valid: false } & Partial<Rect>) | ({ valid: true } & Rect) {
  if (selected.length < 2) return { valid: false }
  const rcs = selected.map(i => toRC(i, cols))
  const minR = Math.min(...rcs.map(([r]) => r))
  const maxR = Math.max(...rcs.map(([r]) => r))
  const minC = Math.min(...rcs.map(([, c]) => c))
  const maxC = Math.max(...rcs.map(([, c]) => c))
  if (selected.length !== (maxR - minR + 1) * (maxC - minC + 1)) return { valid: false }
  return { valid: true, minR, minC, maxR, maxC }
}

// ── Slot detail modal (mirrors CardForm) ─────────────────────────────────────
function SlotModal({ slot, slotIdx, folha, ficharioId, isOwner, isExcess = false, onClose, onSave, onUnmerge, onClear, onBatchSaved, onMove }: {
  slot: Slot; slotIdx: number; folha: BinderFolha; ficharioId: string; isOwner: boolean; isExcess?: boolean; onClose: () => void
  onSave: (slotIdx: number, slot: Slot) => Promise<string | null | undefined>; onUnmerge: (slotIdx: number) => void
  onClear: (slotIdx: number) => Promise<string | null | undefined> // mensagem de erro, ou null se esvaziou
  onBatchSaved?: () => void; onMove?: (() => void) | null
}) {
  const { session } = useAuth()
  const [imageUrl, setImageUrl] = useState(slot.image_url ?? '')
  const [collection, setCollection] = useState(slot.collection ?? '')
  const [language, setLanguage] = useState(slot.language ?? '')
  const [rarity, setRarity] = useState(slot.rarity ?? '')
  const [notes, setNotes] = useState(slot.notes ?? '')
  const [quantity, setQuantity] = useState(String(slot.quantity ?? 1))
  const [pokemonName, setPokemonName] = useState(pokemonById.get(slot.pokemon_id ?? 0) ?? '')
  const physical = usePhysicalCard(slot)
  const [tcgdexId, setTcgdexId] = useState(tcgdexRefOf(slot))
  const [manualValue, setManualValue] = useState(slot.manual_value_brl != null ? String(slot.manual_value_brl) : '')
  const [reading, setReading] = useState('') // '' | 'lendo' | 'ok' | 'falhou'
  const [marketPrice, setMarketPrice] = useState<number | null>(null)

  useEffect(() => {
    setMarketPrice(null)
    if (!tcgdexId) return
    let cancelled = false
    Promise.all([getCardPrices([tcgdexId]), getRates()]).then(([map, rates]) => {
      if (!cancelled) setMarketPrice(marketBrl(map.get(tcgdexId), rates))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [tcgdexId])

  // Foto enviada: tenta reconhecer a carta e preencher os campos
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
      if (d.notes) setNotes(n => n || d.notes)
      if (d.pokemonId && pokemonById.has(d.pokemonId)) setPokemonName(pokemonById.get(d.pokemonId) ?? '')
      setTcgdexId(d.tcgdexId ?? found.id)
      setReading('ok')
    } catch {
      if (seq === readSeq.current) setReading('falhou')
    }
  }
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [removedPath, setRemovedPath] = useState<string | null>(null) // imagem a apagar do Storage só depois de salvar
  const [zoomOpen, setZoomOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const isMerged = (slot.colspan ?? 1) > 1 || (slot.rowspan ?? 1) > 1

  // TCGdex search
  const [showTcg, setShowTcg] = useState(false)
  const [tcgText, setTcgText] = useState('')
  const [tcgResults, setTcgResults] = useState<CardResult[]>([])
  const [tcgStatus, setTcgStatus] = useState('idle')
  const [applyingCard, setApplyingCard] = useState<string | null>(null)
  const [showCamera, setShowCamera] = useState(false)
  const [expandedCard, setExpandedCard] = useState<CardResult | null>(null)
  const [variants, setVariants] = useState<CardVariant<CardResult>[]>([])
  const [loadingVariants, setLoadingVariants] = useState(false)

  const tcgQuery = parseCardNumber(tcgText)
  const tcgNameSearch = !tcgQuery && tcgText.trim().length >= 2 ? tcgText.trim() : null

  useEffect(() => {
    if (!tcgQuery && !tcgNameSearch) { setTcgResults([]); setTcgStatus('idle'); return }
    let cancelled = false
    setTcgStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const found = tcgQuery ? await findCardsByNumber(tcgQuery) : await findCardsByName(tcgNameSearch as string)
        if (!cancelled) { setTcgResults(found); setTcgStatus('done') }
      } catch {
        if (!cancelled) setTcgStatus('error')
      }
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [tcgQuery?.number, tcgQuery?.total, tcgNameSearch])

  async function applyCard(card: CardInput) {
    setApplyingCard(card.id)
    try {
      const details = await getCardDetails(card)
      if (details.image_url) setImageUrl(details.image_url)
      if (details.collection) setCollection(details.collection)
      if (details.language) setLanguage(details.language)
      if (details.rarity) setRarity(details.rarity)
      if (details.notes) setNotes(details.notes)
      if (details.pokemonId && pokemonById.has(details.pokemonId)) setPokemonName(pokemonById.get(details.pokemonId) ?? '')
      if (details.tcgdexId) setTcgdexId(details.tcgdexId)
      setShowTcg(false); setTcgText(''); setTcgResults([])
      setExpandedCard(null)
    } finally {
      setApplyingCard(null)
    }
  }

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

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setSaveError('')
    try {
      const ext = file.name.split('.').pop()
      const path = `${session?.user.id}/${ficharioId}/${folha.id}/${slotIdx}.${ext}`
      const { error } = await supabase.storage.from('slot-images').upload(path, file, { upsert: true })
      if (error) {
        setSaveError(`Erro no upload: ${error.message}`)
      } else {
        // O caminho é sempre o mesmo por espaço: o ?v= força o navegador a buscar a imagem nova
        setImageUrl(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/slot-images/${path}?v=${Date.now()}`)
        if (removedPath === path) setRemovedPath(null)
        readCard(file) // não bloqueia: dá para preencher enquanto lê
      }
    } finally {
      setUploading(false)
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveError('')
    if (manualValue !== '' && !(Number(manualValue) >= 0 && Number(manualValue) <= 100000)) { setSaving(false); setSaveError('Informe um valor entre R$ 0 e R$ 100.000 (ex: 12,50).'); return }
    const extra: Partial<Slot> = { tcgdex_id: tcgdexId || null, manual_value_brl: manualValue === '' ? null : Math.round(Number(manualValue) * 100) / 100 }
    if (isExcess) {
      const qty = Number(quantity)
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) {
        setSaving(false)
        setSaveError(`A quantidade deve ser um número inteiro de 1 a ${MAX_QUANTITY}.`)
        return
      }
      const typed = pokemonName.trim()
      const pokemonId = typed ? pokemonByName.get(typed.toLowerCase()) : null
      if (typed && !pokemonId) {
        setSaving(false)
        setSaveError('Escolha um Pokémon da lista ou deixe o campo em branco.')
        return
      }
      extra.quantity = qty
      extra.pokemon_id = pokemonId ?? null
    }
    const err = await onSave(slotIdx, {
      ...slot,
      ...physical.data,
      occupied: true,
      image_url: imageUrl || null,
      collection: collection || null,
      language: language || null,
      rarity: rarity || null,
      notes: notes || null,
      ...extra,
    } as Slot)
    setSaving(false)
    if (err) { setSaveError(`Não foi possível salvar. ${err}`); return }
    if (removedPath) await supabase.storage.from('slot-images').remove([removedPath])
    onClose()
  }

  // Só marca para remoção: o arquivo sai do Storage quando o espaço for salvo (cancelar não perde a imagem)
  function handleRemoveImage() {
    if (!imageUrl) return
    const path = slotImagePath(imageUrl)
    if (path) setRemovedPath(path)
    setImageUrl('')
    setTcgdexId(null)
    readSeq.current++ // descarta leitura em andamento
    setReading('')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card-por-do-sol rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white/80 px-6 pt-6 pb-4 border-b border-gray-100 flex items-center justify-between dark:bg-[#151829]/90 backdrop-blur dark:border-white/10">
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {isOwner ? 'Editar espaço' : 'Detalhes do espaço'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none dark:text-gray-500 dark:hover:text-gray-300">×</button>
        </div>

        <form onSubmit={handleSave} className="px-6 py-4 flex flex-col gap-4">
          {slot.reserved && (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50/60 px-3 py-2 text-sm text-violet-800 dark:border-violet-400/40 dark:bg-violet-500/10 dark:text-violet-200">
              {reservedImage(slot.reserved) && <img src={reservedImage(slot.reserved) ?? undefined} alt="" className="w-8 aspect-[63/88] object-contain opacity-60 grayscale shrink-0" />}
              <span className="flex-1 min-w-0">Espaço reservado para <strong>{reservedLabel(slot.reserved)}</strong></span>
              {isOwner && slot.reserved.tcgdex_id && !imageUrl && (
                <button type="button" onClick={() => slot.reserved && applyCard(reservedCard(slot.reserved))} disabled={!!applyingCard} className="shrink-0 text-xs font-semibold text-violet-700 underline disabled:opacity-50 dark:text-violet-300">
                  {applyingCard ? '…' : 'Usar esta carta'}
                </button>
              )}
              {isOwner && slot.reserved.pokemon_id && !imageUrl && (
                <button type="button" onClick={() => { setTcgText(slot.reserved?.name ?? ''); setShowTcg(true) }} className="shrink-0 text-xs font-semibold text-violet-700 underline dark:text-violet-300">
                  Buscar cartas
                </button>
              )}
            </div>
          )}
          {/* TCGdex search + camera */}
          {isOwner && (
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTcg(v => !v)}
                  className="flex-1 flex items-center justify-between px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-sm text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300"
                >
                  <span>🔎 Buscar via TCGdex</span>
                  <span className="text-gray-400 dark:text-gray-500">{showTcg ? '▲' : '▼'}</span>
                </button>
                {HAS_CAMERA && (
                  <button
                    type="button"
                    onClick={() => setShowCamera(true)}
                    className="shrink-0 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-sm text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300"
                    title="Escanear carta com câmera"
                  >
                    📷
                  </button>
                )}
              </div>
              {showCamera && (
                <CameraScanner
                  onCardScanned={details => {
                    if (details.image_url) setImageUrl(details.image_url)
                    if (details.collection) setCollection(details.collection)
                    if (details.language) setLanguage(details.language)
                    if (details.rarity) setRarity(details.rarity)
                    if (details.notes) setNotes(details.notes)
                    if (details.pokemonId && pokemonById.has(details.pokemonId)) setPokemonName(pokemonById.get(details.pokemonId) ?? '')
                    if (details.tcgdexId) setTcgdexId(details.tcgdexId)
                    setShowCamera(false)
                  }}
                  onClose={() => setShowCamera(false)}
                  batchDestination={isExcess ? { kind: 'excesso' } : { kind: 'fichario', id: ficharioId }}
                  onBatchSaved={onBatchSaved}
                />
              )}

              {showTcg && (
                <div className="mt-2 flex flex-col gap-2">
                  <input
                    autoFocus
                    type="text"
                    value={tcgText}
                    onChange={e => setTcgText(e.target.value)}
                    placeholder="Nome ou número, ex: Pikachu ou 019/114"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40"
                  />
                  {tcgStatus === 'loading' && <p className="text-xs text-gray-400 text-center py-2 dark:text-gray-500">Procurando…</p>}
                  {tcgStatus === 'error' && <p className="text-xs text-red-500 text-center py-2">Erro ao buscar. Verifique a internet.</p>}
                  {tcgStatus === 'done' && tcgResults.length === 0 && <p className="text-xs text-gray-400 text-center py-2 dark:text-gray-500">Nenhuma carta encontrada.</p>}
                  {tcgStatus === 'done' && tcgResults.length > 0 && (
                    <ul className="flex flex-col gap-1 max-h-56 overflow-y-auto">
                      {tcgResults.slice(0, 50).map(card => (
                        <li key={card.id} className="shrink-0 rounded-lg border border-gray-100 dark:border-white/10 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => expandCard(card)}
                            disabled={!!applyingCard}
                            className="w-full flex items-center gap-2 text-left px-2 py-1.5 hover:bg-gray-50 transition-colors disabled:opacity-60 dark:hover:bg-white/5"
                          >
                            {card.image
                              ? <img src={`${card.image}/low.webp`} alt={card.name} loading="lazy" className="w-9 aspect-[63/88] object-contain rounded shrink-0" />
                              : <div className="w-9 aspect-[63/88] rounded bg-gray-100 shrink-0 dark:bg-white/5" />}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-gray-800 leading-tight truncate dark:text-gray-200">{card.name}</p>
                              <p className="text-xs text-gray-400 truncate dark:text-gray-500">{card.setName} · {card.localId}/{card.total ?? '?'}</p>
                            </div>
                            <span className="text-gray-400 text-xs shrink-0">{expandedCard?.id === card.id ? '▲' : '▼'}</span>
                          </button>
                          {expandedCard?.id === card.id && (
                            <div className="border-t border-gray-100 dark:border-white/10 px-2 py-1.5">
                              {loadingVariants ? (
                                <p className="text-xs text-gray-400 dark:text-gray-500">Buscando idiomas…</p>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {variants.map(v => (
                                    <button
                                      key={v.lang}
                                      type="button"
                                      onClick={() => applyCard(v.card)}
                                      disabled={!!applyingCard}
                                      className="flex items-center gap-1 px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50 text-xs font-medium text-gray-700 transition-colors disabled:opacity-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
                                    >
                                      <span>{v.flag}</span>
                                      <span>{applyingCard === v.card.id ? '…' : v.label}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Image */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2 dark:text-gray-300">Imagem da carta</label>
            {imageUrl ? (
              <div className="relative mb-3 w-32">
                <button type="button" onClick={() => setZoomOpen(true)} title="Ver de perto" aria-label="Ver a carta de perto"
                  className="block w-32 rounded-xl overflow-hidden cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-violet-400">
                  <img src={imageUrl} alt="Carta" className="w-32 rounded-xl shadow-sm object-contain" style={{ aspectRatio: '63/88' }} />
                </button>
                {isOwner && (
                  <button type="button" onClick={handleRemoveImage} className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full text-xs hover:bg-red-600 flex items-center justify-center shadow">×</button>
                )}
              </div>
            ) : (
              <div className="w-32 mb-3 rounded-xl bg-gray-50 border-2 border-dashed border-gray-200 flex items-center justify-center dark:bg-white/5 dark:border-white/15" style={{ aspectRatio: '63/88' }}>
                <span className="text-gray-300 text-xs dark:text-gray-600">Sem foto</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {isOwner && (
                <>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/10">
                    {uploading ? 'Enviando…' : imageUrl ? 'Trocar imagem' : 'Selecionar imagem'}
                  </button>
                </>
              )}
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
            {zoomOpen && imageUrl && <CardZoomViewer src={imageUrl} onClose={() => setZoomOpen(false)} />}
          </div>

          {/* Collection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Coleção</label>
            {isOwner ? (
              <input type="text" value={collection} onChange={e => setCollection(e.target.value)}
                placeholder="ex: Base Set, Scarlet & Violet…"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">{slot.collection || '—'}</p>
            )}
          </div>

          {/* Language */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Idioma</label>
            {isOwner ? (
              <select value={language} onChange={e => setLanguage(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40">
                <option value="">Selecionar…</option>
                {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">{LANGUAGES.find(l => l.value === slot.language)?.label || '—'}</p>
            )}
          </div>

          {/* Rarity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Raridade</label>
            {isOwner ? (
              <select value={rarity} onChange={e => setRarity(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40">
                <option value="">Selecionar…</option>
                {RARITIES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">{RARITIES.find(r => r.value === slot.rarity)?.label || '—'}</p>
            )}
          </div>

          {isExcess && (
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div className="min-w-0">
                <label htmlFor="slot-pokemon" className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Pokémon</label>
                {isOwner ? (
                  <>
                    <input id="slot-pokemon" type="text" list="slot-pokemon-list" value={pokemonName} onChange={e => setPokemonName(e.target.value)}
                      placeholder="Nome do Pokémon (opcional)"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
                    <datalist id="slot-pokemon-list">{POKEMON_OPTIONS}</datalist>
                  </>
                ) : (
                  <p className="text-sm text-gray-600 dark:text-gray-300">{pokemonById.get(slot.pokemon_id ?? 0) ?? '—'}</p>
                )}
              </div>
              <div>
                <label htmlFor="slot-quantity" className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Quantidade</label>
                {isOwner ? (
                  <input id="slot-quantity" type="number" min="1" max={MAX_QUANTITY} value={quantity} onChange={e => setQuantity(e.target.value)} onWheel={e => e.currentTarget.blur()}
                    className="w-20 border border-gray-200 rounded-lg px-3 py-2 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:focus:ring-violet-500/40" />
                ) : (
                  <p className="text-sm text-gray-600 dark:text-gray-300">{slot.quantity ?? 1}</p>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Notas</label>
            {isOwner ? (
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
                placeholder="Observações sobre a carta…"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 resize-none bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">{slot.notes || '—'}</p>
            )}
          </div>

          {/* Valor */}
          <div>
            <label htmlFor="slot-value" className="block text-sm font-medium text-gray-700 mb-1 dark:text-gray-300">Valor (R$)</label>
            {isOwner ? (
              <input id="slot-value" type="number" min="0" max="100000" step="0.01" inputMode="decimal" value={manualValue} onChange={e => setManualValue(e.target.value)}
                placeholder={marketPrice != null ? `Mercado: ${formatBRL(marketPrice)}` : 'Opcional'}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">{formatBRL(manualValue !== '' ? Number(manualValue) : marketPrice)}</p>
            )}
            {isOwner && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{marketPrice != null ? `Preço de mercado: ${formatBRL(marketPrice)}. Deixe vazio para usar esse valor.` : 'Sem preço de mercado: informe o valor manualmente se quiser.'}</p>}
          </div>

          {isOwner
            ? <PhysicalFields physical={physical} current={manualValue === '' ? marketPrice : Number(manualValue)} reference={{ tcgdexId, language }} />
            : slot.condition && <p className="text-sm text-gray-600 dark:text-gray-300">Estado de conservação: {slot.condition}</p>}
          {saveError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{saveError}</p>}

          {isOwner && (
            <div className="flex flex-col gap-2 pt-2 border-t border-gray-100 dark:border-white/10">
              {/* Save */}
              <div className="flex gap-3">
                <button type="submit" disabled={saving || uploading || reading === 'lendo'}
                  className="flex-1 py-2.5 bg-violet-600 text-white font-semibold rounded-xl hover:bg-violet-700 transition-colors disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
                  {saving ? 'Salvando…' : 'Salvar'}
                </button>
                <button type="button" onClick={onClose}
                  className="flex-1 py-2.5 border border-gray-200 text-gray-600 font-semibold rounded-xl hover:bg-gray-50 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10">
                  Cancelar
                </button>
              </div>

              {/* Move (no celular é o único jeito; no PC também dá para arrastar) */}
              {onMove && (slot.occupied || slot.image_url) && (
                <button type="button" onClick={onMove}
                  className="w-full py-2.5 border border-violet-200 text-violet-700 rounded-xl hover:bg-violet-50 transition-colors text-sm font-semibold dark:border-violet-400/40 dark:text-violet-300 dark:hover:bg-violet-500/10">
                  Mover para…
                </button>
              )}

              {/* Clear slot */}
              {slot.occupied && (
                <button type="button" onClick={async () => { if (!(await onClear(slotIdx))) onClose() }}
                  className="w-full py-2.5 border border-gray-200 text-gray-500 rounded-xl hover:bg-gray-50 transition-colors text-sm dark:border-white/15 dark:text-gray-400 dark:hover:bg-white/10">
                  Desmarcar espaço
                </button>
              )}

              {/* Unmerge */}
              {isMerged && (
                <button type="button" onClick={() => { onUnmerge(slotIdx); onClose() }}
                  className="w-full py-2.5 border border-red-200 text-red-500 rounded-xl hover:bg-red-50 transition-colors text-sm dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-500/10">
                  Desmesclar
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
// ficharioId vem da rota /ficharios/:id ou da ExcessoPage (o Excesso do usuário)
export default function FicharioDetailPage({ ficharioId: idProp }: { ficharioId?: string } = {}) {
  const params = useParams()
  const id = (idProp ?? params.id) as string // a rota sempre tem :id (ou vem do Excesso)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mode: Mode = searchParams.get('mode') === 'mobile' || (!searchParams.get('mode') && window.matchMedia('(max-width: 767px)').matches) ? 'mobile' : 'pc'
  const isPC = mode !== 'mobile'
  const { session, loading: authLoading } = useAuth()

  const [fichario, setFichario] = useState<Fichario | null>(null)
  const [folhas, setFolhas] = useState<BinderFolha[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [addingFolha, setAddingFolha] = useState(false)
  const [deletingFolha, setDeletingFolha] = useState(false)
  const [deleteMsg, setDeleteMsg] = useState('')
  // Cada "página" da navegação é uma visualização: duas folhas no PC, uma no celular
  const [currentPage, setCurrentPage] = useState(1)
  const [mergeMode, setMergeMode] = useState(false)
  const [unmergeMode, setUnmergeMode] = useState(false)
  const [selFolhaIdx, setSelFolhaIdx] = useState<number | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [openSlot, setOpenSlot] = useState<{ fi: number; idx: number; prefill?: CardDetails } | null>(null)
  const [copied, setCopied] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')

  const isPokedex = fichario?.name === POKEDEX_EXTRA
  const isOwner = !isPokedex && !!session?.user?.id && fichario?.user_id === session.user.id
  const isInternal = isInternalName(fichario?.name)
  const isExcess = fichario?.name === EXCESSO
  const canRename = isOwner && !isInternal
  const [ownerName, setOwnerName] = useState<string | null>(null)
  const displayName = isPokedex ? 'Pokédex' : !isInternal
    ? fichario?.name ?? ''
    : (isExcess && !isOwner && ownerName) ? `Excesso de ${ownerName}` : (INTERNAL_LABELS[fichario?.name ?? ''] ?? 'Fichário')
  const cols = fichario?.cols ?? 3
  const rows = fichario?.rows ?? 3
  const perView = isPC ? 2 : 1
  // Filtros no Excesso e em todo fichário público (inclusive a Pokédex), para quem abre pelo link
  const filters = useExcessFilters(isExcess || !!fichario?.is_public, folhas, cols * rows, setCurrentPage)
  const totalPages = Math.ceil(filters.pages.length / perView)
  const page = Math.min(Math.max(currentPage, 1), totalPages || 1)
  const firstFi = (page - 1) * perView
  const { valid: rectValid } = validateRect(selected, cols)

  // Mede a área disponível para encaixar as folhas sem rolagem
  const [area, setArea] = useState({ w: 0, h: 0 })
  const areaObserver = useRef<ResizeObserver | null>(null)
  const areaRef = useCallback((el: HTMLElement | null) => {
    areaObserver.current?.disconnect()
    if (!el) return
    // Mede já ao montar: o ResizeObserver pode demorar (aba em segundo plano) e, sem medida, as cartas
    // ficariam no tamanho máximo e o fichário estouraria a tela
    setArea(contentBox(el))
    areaObserver.current = new ResizeObserver(([entry]) => setArea({ w: entry.contentRect.width, h: entry.contentRect.height }))
    areaObserver.current.observe(el)
  }, [])

  let cardH
  if (isPC) {
    const fitH = (area.h - binderChromeH(true) - GAP * (rows - 1)) / rows
    const fitW = ((area.w - binderChromeW(2)) / 2 - GAP * (cols - 1)) / cols * CARD_RATIO
    cardH = area.h > 0 ? Math.max(60, Math.min(CARD_MAX_H, fitH, fitW)) : CARD_MAX_H
  } else {
    const fitW = (area.w - binderChromeW(1) - GAP * (cols - 1)) / cols
    cardH = area.w > 0 ? fitW * CARD_RATIO : 0
  }
  const cardW = cardH / CARD_RATIO

  useEffect(() => {
    // Esta rota é pública: sem esperar o login ser recuperado, o dono seria tratado como visitante
    // e o próprio fichário privado apareceria como "não encontrado" ao abrir pelo link ou recarregar
    if (authLoading) return
    let cancelled = false // resposta de um fichário anterior não sobrescreve o atual
    setLoading(true)
    setCurrentPage(1)
    setOpenSlot(null)
    setNotFound(false)
    setLoadError('')
    setOwnerName(null)
    async function load() {
      const { data: fich, error: fichErr } = await supabase
        .from('ficharios')
        .select('id, user_id, name, is_public, cols, rows, created_at')
        .eq('id', id)
        .maybeSingle()
      // Sem linha = não existe ou não é visível para quem está vendo; erro = falha de rede/servidor
      if (fichErr) throw fichErr
      if (cancelled) return
      if (!fich || (!fich.is_public && fich.user_id !== session?.user?.id)) { setNotFound(true); return }
      const pages = await loadBinderPages(fich, session?.user?.id)
      if (cancelled) return
      if (!pages) { setNotFound(true); return }
      setFichario(fich)
      // Folhas numeradas da Pokédex não têm id/position, mas só as extras são gravadas (a Pokédex é só leitura)
      setFolhas(pages as BinderFolha[])
      // Nome do dono para visitantes logados ("Excesso de <nome>"); profiles só é legível por quem está logado
      if (fich.name === EXCESSO && session?.user && fich.user_id !== session.user.id) {
        const { data: prof } = await supabase.from('profiles').select('display_name').eq('id', fich.user_id).maybeSingle()
        if (!cancelled) setOwnerName(prof?.display_name ?? null)
      }
    }
    load()
      .catch(err => { if (!cancelled) setLoadError(err?.message ?? 'Falha de conexão.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [id, session?.user?.id, authLoading])

  const visibility = useFicharioVisibility({
    ficharioId: fichario?.id,
    isPublic: !!fichario?.is_public,
    onSaved: isPublic => setFichario(prev => (prev ? { ...prev, is_public: isPublic } : prev)),
    nome: isExcess ? 'seu Excesso' : 'este fichário',
  })

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [dragging, setDragging] = useState<{ fi: number; idx: number } | null>(null) // PC: { fi, idx } da carta sendo arrastada
  const [moving, setMoving] = useState<{ fi: number; idx: number; key?: string } | null>(null) // { fi, idx, key? } → janela "Mover para…"
  const [deletingFichario, setDeletingFichario] = useState(false)
  const [deleteFicharioError, setDeleteFicharioError] = useState('')

  async function handleDeleteFichario() {
    setDeletingFichario(true)
    setDeleteFicharioError('')
    const err = await deleteFichario(id)
    setDeletingFichario(false)
    if (err) { setDeleteFicharioError(`Não foi possível excluir. ${err}`); return }
    navigate(`/ficharios?mode=${mode}`, { replace: true })
  }

  async function handleCopyLink() {
    if (!await copyPublicLink('ficharios', id)) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function startRename() {
    setNameInput(fichario?.name ?? '')
    setEditingName(true)
  }

  // Aviso temporário na tela para ações que não foram salvas
  function flash(msg: string) {
    setDeleteMsg(msg)
    setTimeout(() => setDeleteMsg(''), 4000)
  }

  async function commitRename() {
    const trimmed = nameInput.trim()
    setEditingName(false)
    if (!trimmed || trimmed === fichario?.name) return
    const { data, error } = await supabase.from('ficharios').update({ name: trimmed }).eq('id', id).select('name')
    if (error || !data?.length) { flash(`Não foi possível renomear. ${error?.message ?? ''}`); return }
    setFichario(prev => (prev ? { ...prev, name: data[0].name } : prev))
  }

  function handleRenameKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') commitRename()
    if (e.key === 'Escape') setEditingName(false)
  }

  async function handleAddFolha() {
    setAddingFolha(true)
    // Depois de excluir folhas, folhas.length pode repetir uma posição existente
    const position = folhas.reduce((max, f) => Math.max(max, f.position), -1) + 1
    const { data, error } = await tracked(() => supabase
      .from('folhas')
      .insert({ fichario_id: id as string, position, slots: asJson(makeSlots(cols, rows)) })
      .select('id, position, slots')
      .single())
    setAddingFolha(false)
    if (error || !data) { flash(`Não foi possível adicionar a folha. ${error?.message ?? ''}`); return null }
    setFolhas(prev => {
      const next = [...prev, { ...data, slots: slotsOf(data.slots) }]
      setCurrentPage(Math.ceil(next.length / perView))
      return next
    })
    return data
  }

  // Busca do menu no Excesso: a carta escolhida vai para o primeiro espaço vazio (cria folha se precisar)
  // e o espaço abre já preenchido, para ajustar a quantidade e salvar
  async function addCardToExcess(prefill: CardDetails) {
    if (filters.active) filters.clear()
    let fi = -1
    let idx = -1
    for (let f = 0; f < folhas.length && fi < 0; f++) {
      const i = folhas[f].slots.findIndex(s => s && !s.occupied && !s.image_url)
      if (i >= 0) { fi = f; idx = i }
    }
    if (fi < 0) {
      const created = await handleAddFolha()
      if (!created) return
      fi = folhas.length
      idx = 0
    }
    setCurrentPage(Math.floor(fi / perView) + 1)
    setOpenSlot({ fi, idx, prefill })
  }

  useRegisterCardSearchTarget({ enabled: isExcess && isOwner, label: 'Excesso', onChoose: addCardToExcess })

  // Valor do fichário: soma de cada espaço com carta (manual ou preço de mercado) × quantidade
  // Sem tcgdex_id salvo, usa o id lido da imagem oficial da TCGdex
  const valuedSlots = isPokedex ? [] : folhas.flatMap(f => f.slots.filter((sl): sl is Slot => !!sl && (!!tcgdexRefOf(sl) || sl.manual_value_brl != null)))
    .map(sl => ({ tcgdex_id: tcgdexRefOf(sl), manual_value_brl: sl.manual_value_brl, quantity: isExcess ? (sl.quantity ?? 1) : 1 }))
  const valueKey = valuedSlots.map(v => `${v.tcgdex_id}:${v.manual_value_brl}:${v.quantity}`).join('|')
  const [binderValue, setBinderValue] = useState<{ total: number; semPreco: number } | null>(null)
  useEffect(() => {
    if (!valuedSlots.length) { setBinderValue(null); return }
    let cancelled = false
    Promise.all([getCardPrices(valuedSlots.map(v => v.tcgdex_id)), getRates()])
      .then(([map, rates]) => { if (!cancelled) setBinderValue(totalValue(valuedSlots, map, rates)) })
      .catch(() => { if (!cancelled) setBinderValue(null) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula quando cartas/valores mudam
  }, [valueKey])
  const valueBadge = binderValue && (
    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
      Valor: {formatBRL(binderValue.total)}{binderValue.semPreco > 0 && <span className="font-normal text-gray-500 dark:text-gray-400"> ({binderValue.semPreco} sem preço)</span>}
    </span>
  )

  // Gravações em andamento: a releitura automática não roda durante elas e descarta o que leu se uma começou no meio
  const writing = useRef(0)
  const writeSeq = useRef(0)
  async function tracked<T>(write: () => PromiseLike<T>): Promise<T> {
    writing.current++
    writeSeq.current++
    try { return await write() } finally { writing.current-- }
  }

  // Grava otimista e, se o banco recusar, volta a folha ao estado anterior. Devolve a mensagem de erro ou null.
  async function updateSlots(folha: BinderFolha, newSlots: SlotList): Promise<string | null> {
    return tracked(async () => {
      setFolhas(prev => prev.map(f => f.id === folha.id ? { ...f, slots: newSlots } : f))
      const { data, error } = await supabase.from('folhas').update(toRow(pageUpdate(newSlots, folha))).eq('id', folha.id).select('id')
      if (!error && data?.length) { notifyCollectionChanged(); return null } // outras abas releem na hora
      setFolhas(prev => prev.map(f => f.id === folha.id ? { ...f, slots: folha.slots } : f))
      const msg = error?.code === 'PGRST204' ? 'O banco ainda não foi atualizado para registrar compras.' : error?.message ?? 'O banco não confirmou a alteração.'
      flash(`Não foi possível salvar a folha. ${msg}`)
      return msg
    })
  }

  // Releitura a cada 15 s: pega cartas colocadas em outra aba/aparelho (ou pelas Trocas) sem recarregar a página
  async function refreshFolhas({ isStale }: { isStale: () => boolean }) {
    if (writing.current > 0 || !fichario) return
    const seq = writeSeq.current
    const data = await loadBinderPages(fichario, session?.user?.id)
    // A tela já tem uma versão mais nova, trocou de fichário ou entrou em edição enquanto lia
    if (writing.current > 0 || seq !== writeSeq.current || isStale()) return
    if (!data) { setNotFound(true); return }
    setFolhas(prev => keepIfSame(prev, data as BinderFolha[]))
  }
  useAutoRefresh(refreshFolhas, {
    key: id,
    enabled: fichario?.id === id && !loading && !notFound && !loadError,
    // Parado enquanto um espaço está aberto ou o fichário está sendo editado (não desfaz nada que não foi salvo)
    paused: !!openSlot || mergeMode || unmergeMode || editingName || addingFolha || deletingFolha || confirmDelete || duplicating || !!moving || !!dragging,
  })

  // Mover carta: só o dono, fora da Pokédex; destinos carregam ao arrastar ou abrir "Mover para…"
  const canMove = isOwner && !isPokedex
  const moveDestinations = useMoveDestinations(session?.user?.id, fichario, canMove && (!!dragging || !!moving))

  function handleMoved({ label, merged, sourceKeepsCard }: { label: string; merged: boolean; sourceKeepsCard: boolean }) {
    setMoving(null)
    flash(`Carta movida para ${label}${merged ? ' (somada na quantidade)' : ''}${sourceKeepsCard ? '. Aqui ficou uma cópia a menos.' : '.'}`)
    refreshFolhas({ isStale: () => false }).catch(() => {}) // se falhar, a releitura automática pega depois
  }

  // Lote salvo pelo scanner do espaço aberto: fecha o espaço (a folha dele está velha) e relê as folhas
  function handleBatchSaved() {
    setOpenSlot(null)
    // Se falhar ou houver gravação em curso, a releitura automática (15 s) pega depois
    refreshFolhas({ isStale: () => false }).catch(() => {})
  }

  function handleSlotClick(fi: number, idx: number) {
    const slot = folhas[fi]?.slots[idx]
    if (!slot || (isPokedex && !slot.image_url)) return

    if (mergeMode && isOwner) {
      // A mesclagem vale para uma folha por vez: clicar na outra recomeça a seleção
      if (selFolhaIdx !== fi) { setSelFolhaIdx(fi); setSelected([idx]); return }
      setSelected(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
      return
    }

    if (unmergeMode && isOwner) {
      const isMerged = (slot.colspan ?? 1) > 1 || (slot.rowspan ?? 1) > 1
      if (isMerged) handleUnmerge(fi, idx)
      return
    }

    setOpenSlot({ fi, idx })
  }

  async function handleSaveSlot(fi: number, idx: number, updatedSlot: Slot) {
    const folha = folhas[fi]
    if (!folha) return
    const previous = folha.slots[idx]
    const identity = (slot: Slot | null) => tcgdexRefOf(slot) || slot?.image_url
    const added = !previous?.occupied || identity(previous) !== identity(updatedSlot)
    const added_at = added ? new Date().toISOString() : previous?.added_at
    const newSlots = folha.slots.map((s, i) => i === idx ? { ...(s ?? makeSlot()), ...updatedSlot, added_at } : s)
    return updateSlots(folha, newSlots)
  }

  async function handleClearSlot(fi: number, idx: number) {
    const folha = folhas[fi]
    if (!folha) return null
    const slots = folha.slots
    const slot = slots[idx]
    if (!slot) return null
    // A reserva do modelo continua: a carta genérica volta a aparecer
    const cleared = { ...makeSlot(), colspan: slot.colspan ?? 1, rowspan: slot.rowspan ?? 1, ...(slot.reserved ? { reserved: slot.reserved } : {}) }
    const newSlots = slots.map((s, i) => i === idx ? cleared : s)
    const err = await updateSlots(folha, newSlots)
    // A imagem só sai do Storage depois que o espaço foi limpo no banco
    const path = slotImagePath(slot.image_url)
    if (!err && path) await supabase.storage.from('slot-images').remove([path])
    return err
  }

  function handleUnmerge(fi: number, masterIdx: number) {
    const folha = folhas[fi]
    if (!folha) return
    const slots = folha.slots
    const master = slots[masterIdx]
    if (!master) return
    const [masterR, masterC] = toRC(masterIdx, cols)
    const newSlots = slots.map((s, i) => {
      if (i === masterIdx) return makeSlot()
      const [r, c] = toRC(i, cols)
      if (r >= masterR && r < masterR + (master.rowspan ?? 1) && c >= masterC && c < masterC + (master.colspan ?? 1))
        return makeSlot()
      return s
    })
    updateSlots(folha, newSlots)
  }

  function handleConfirmMerge() {
    const folha = selFolhaIdx == null ? undefined : folhas[selFolhaIdx]
    if (!folha || !rectValid) return
    const slots = folha.slots
    const result = validateRect(selected, cols)
    if (!result.valid) return
    const { minR, minC, maxR, maxC } = result
    // Mesclar apagaria a reserva do modelo (e a numeração ficaria com buracos)
    if (selected.some(i => slots[i]?.reserved)) {
      flash('Não dá para mesclar espaços reservados pelo modelo.')
      return
    }
    const colspan = maxC - minC + 1
    const rowspan = maxR - minR + 1
    const newSlots = slots.map((s, i) => {
      if (s === null) return null
      const [r, c] = toRC(i, cols)
      if (r < minR || r > maxR || c < minC || c > maxC) return s
      if (r === minR && c === minC) return { ...makeSlot(), colspan, rowspan }
      return null
    })
    updateSlots(folha, newSlots)
    setSelected([])
    setSelFolhaIdx(null)
    setMergeMode(false)
    setUnmergeMode(false)
  }

  function isFolhaEmpty(s: SlotList) {
    // Folha só com reservas do modelo não é vazia: excluí-la apagaria as reservas sem aviso
    return s.every(slot => slot === null || (!slot.occupied && !slot.image_url && !slot.collection && !slot.language && !slot.rarity && !slot.notes && !slot.reserved))
  }

  async function handleDeleteFolha(fi: number) {
    const folha = folhas[fi]
    if (!folha) return
    if (!isFolhaEmpty(folha.slots)) {
      setDeleteMsg('Esta folha tem conteúdo e não pode ser excluída.')
      setTimeout(() => setDeleteMsg(''), 3000)
      return
    }
    setDeletingFolha(true)
    const { data, error } = await tracked(() => supabase.from('folhas').delete().eq('id', folha.id).select('id'))
    setDeletingFolha(false)
    if (error || !data?.length) { flash(`Não foi possível excluir a folha. ${error?.message ?? ''}`); return }
    // A partir do estado atual (não do de antes da exclusão): não desfaz outra mudança feita nesse meio-tempo
    setFolhas(prev => {
      const next = prev.filter(f => f.id !== folha.id)
      setCurrentPage(p => Math.min(p, Math.ceil(next.length / perView) || 1))
      return next
    })
  }

  if (loading) return (
    <div className="min-h-full flex items-center justify-center text-gray-400 text-sm bg-por-do-sol dark:text-gray-500">Carregando…</div>
  )
  if (loadError) return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol p-4 text-center">
      <p className="text-gray-600 dark:text-gray-300">Não foi possível carregar o fichário. Verifique sua conexão.</p>
      <p className="text-xs text-gray-400 dark:text-gray-500">{loadError}</p>
      <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-violet-600 text-white font-semibold dark:bg-violet-500">Tentar de novo</button>
    </div>
  )
  if (notFound || !fichario) return (
    <div className="min-h-full flex flex-col items-center justify-center gap-4 bg-por-do-sol">
      <p className="text-gray-500 dark:text-gray-400">Fichário não encontrado.</p>
      <button onClick={() => navigate(`/ficharios?mode=${mode}`)} className="text-violet-600 font-semibold dark:text-violet-400">← Voltar</button>
    </div>
  )

  const openFolha = openSlot ? folhas[openSlot.fi] : null
  const baseSlot = openFolha && openSlot ? openFolha.slots[openSlot.idx] : null
  // Carta vinda da busca do menu: abre o espaço preenchido (só é gravado ao salvar)
  const prefill = openSlot?.prefill
  const openSlotData = baseSlot && prefill ? {
    ...baseSlot,
    tcgdex_id: prefill.tcgdexId ?? null,
    image_url: prefill.image_url ?? null,
    collection: prefill.collection ?? null,
    language: prefill.language ?? null,
    rarity: prefill.rarity ?? null,
    notes: prefill.notes ?? null,
    pokemon_id: prefill.pokemonId ?? null,
  } : baseSlot

  // ── Reusable sub-elements ─────────────────────────────────────────────────

  const mergeControls = isOwner && !filters.active && folhas.length > 0 && (
    <div className="flex items-center gap-2 flex-wrap ml-auto">
      {!mergeMode && !unmergeMode && (
        <>
          <button onClick={() => setMergeMode(true)}
            className="text-xs px-3 py-1 rounded-lg bg-white hover:bg-gray-100 border border-gray-300 text-gray-600 transition-colors dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/20 dark:text-gray-300">
            Mesclar espaços
          </button>
          <button onClick={() => setUnmergeMode(true)}
            className="text-xs px-3 py-1 rounded-lg bg-white hover:bg-gray-100 border border-gray-300 text-gray-600 transition-colors dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/20 dark:text-gray-300">
            Desmesclar
          </button>
        </>
      )}
      {mergeMode && (
        <>
          <span className="text-xs text-gray-500 shrink-0 dark:text-gray-400">Selecione os espaços</span>
          <button onClick={handleConfirmMerge} disabled={!rectValid}
            className="text-xs px-3 py-1 rounded-lg bg-violet-600 text-white disabled:opacity-40 hover:bg-violet-700 transition-colors dark:bg-violet-500 dark:hover:bg-violet-600">
            Confirmar
          </button>
          <button onClick={() => { setSelected([]); setSelFolhaIdx(null); setMergeMode(false) }}
            className="text-xs px-3 py-1 rounded-lg bg-white hover:bg-gray-100 border border-gray-300 text-gray-600 transition-colors dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/20 dark:text-gray-300">
            Cancelar
          </button>
          {selected.length >= 2 && !rectValid && <span className="text-xs text-red-400">Retângulo contíguo</span>}
        </>
      )}
      {unmergeMode && (
        <>
          <span className="text-xs text-orange-500 shrink-0">Clique num espaço mesclado</span>
          <button onClick={() => setUnmergeMode(false)}
            className="text-xs px-3 py-1 rounded-lg bg-white hover:bg-gray-100 border border-gray-300 text-gray-600 transition-colors dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/20 dark:text-gray-300">
            Encerrar
          </button>
        </>
      )}
    </div>
  )

  const gridStyle = { gridTemplateColumns: `repeat(${cols}, ${cardW}px)`, gridTemplateRows: `repeat(${rows}, ${cardH}px)`, gap: `${GAP}px` }

  function renderFolha(fi: number, side: 'left' | 'right' | 'single') {
    const folha = filters.pages[fi]
    // Lado direito sem folha (quantidade ímpar): página em branco, só para fechar o visual
    if (!folha) return (
      <BinderPage side={side} label="sem folha">
        <div className="grid opacity-40" style={gridStyle}>
          {Array.from({ length: cols * rows }).map((_, i) => <EmptyPocket key={i} />)}
        </div>
      </BinderPage>
    )
    const actions = isOwner && !filters.active && (
      <button onClick={() => handleDeleteFolha(fi)} disabled={deletingFolha} title="Excluir folha"
        className="px-1.5 rounded text-white/60 hover:text-red-300 hover:bg-white/10 transition-colors disabled:opacity-40">
        Excluir
      </button>
    )
    return (
      <BinderPage side={side} label={filters.active ? `Resultados · ${fi + 1}` : `Folha ${fi + 1}`} actions={actions}>
        <div className="grid" style={gridStyle}>
          {folha.slots.map((slot, idx) => {
            if (slot === null) return null
            const isMerged = (slot.colspan ?? 1) > 1 || (slot.rowspan ?? 1) > 1
            const isSelected = selFolhaIdx === fi && selected.includes(idx)
            const hasImage = !!slot.image_url
            const isOccupied = slot.occupied
            // PC: carta pode ser arrastada para o painel de destinos (fora dos modos de mesclar)
            const draggable = isPC && canMove && (hasImage || isOccupied) && !mergeMode && !unmergeMode
            const origin = filters.active ? (slot as FilteredSlot).source : { fi, idx }

            // O arrastar fica num div em volta: o Firefox não arrasta <button>
            return (
              <div
                key={idx}
                style={{ gridColumn: `span ${slot.colspan}`, gridRow: `span ${slot.rowspan}` }}
                className="relative"
                draggable={draggable || undefined}
                onDragStart={draggable ? e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'carta'); setDragging(origin) } : undefined}
                onDragEnd={draggable ? () => setDragging(null) : undefined}
              >
              <button
                aria-label={filters.active ? `Folha ${(slot as FilteredSlot).source.fi + 1}, espaço ${(slot as FilteredSlot).source.idx + 1}` : undefined}
                onClick={() => filters.active ? handleSlotClick((slot as FilteredSlot).source.fi, (slot as FilteredSlot).source.idx) : handleSlotClick(fi, idx)}
                className={[
                  'absolute inset-0 w-full h-full rounded-lg border-2 transition-all overflow-hidden',
                  hasImage ? 'bolso-fichario border-transparent'
                    : isOccupied ? 'bg-violet-400 border-violet-500 shadow-sm dark:bg-violet-500/55'
                    : isMerged ? 'bolso-fichario border-dashed border-gray-300 dark:border-white/20'
                    : 'bolso-fichario border-transparent',
                  isSelected ? 'ring-2 ring-violet-500 ring-offset-1 border-violet-400 dark:ring-offset-[#1C1B33]' : '',
                  unmergeMode && isOwner && isMerged ? 'ring-2 ring-orange-400 ring-offset-1 border-orange-300 cursor-pointer hover:ring-orange-500 dark:ring-offset-[#1C1B33]' : '',
                  mergeMode && isOwner ? 'cursor-pointer hover:ring-2 hover:ring-violet-300 hover:ring-offset-1' : '',
                  !mergeMode && !unmergeMode ? 'cursor-pointer' : '',
                ].filter(Boolean).join(' ')}
              >
                {hasImage ? (
                  // Pokédex: Pokémon que falta aparece como a reserva de modelo (carta genérica apagada)
                  <img src={slot.image_url ?? undefined} alt={slot.name ?? ''} draggable={false} className={`absolute inset-0 w-full h-full object-contain ${isPokedex && !isOccupied ? 'opacity-35 grayscale' : ''}`} />
                ) : slot.reserved ? (
                  // Reservado: apagado enquanto vazio; marcado (sem foto) mostra a carta genérica mais forte
                  <>
                    {reservedImage(slot.reserved) && <img src={reservedImage(slot.reserved) ?? undefined} alt="" loading="lazy" className={`absolute inset-0 w-full h-full object-contain ${isOccupied ? 'opacity-80' : 'opacity-35 grayscale'}`} />}
                    <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] leading-tight px-1 py-0.5 truncate">{reservedLabel(slot.reserved)}</span>
                    <span className="sr-only">{isOccupied ? 'Carta sem foto' : 'Espaço reservado vazio'}</span>
                  </>
                ) : (
                  <span className={`absolute inset-[10%] rounded-md border pointer-events-none ${isOccupied ? 'border-violet-300/50' : 'border-black/5 dark:border-white/5'}`} />
                )}
                <GradeBadge card={slot} />
                {isPokedex && hasImage && !isOccupied && slot.name && (
                  <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] leading-tight px-1 py-0.5 truncate">{slot.name}</span>
                )}
                {isPokedex && hasImage && isOccupied && (
                  <span className="absolute top-1 right-1 rounded-full bg-green-600 px-1 text-xs text-white">✓</span>
                )}
                {isExcess && (slot.quantity ?? 1) > 1 && (
                  <span className="absolute bottom-1 right-1 min-w-6 px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-xs font-bold leading-none shadow dark:bg-violet-500">
                    <span aria-hidden="true">×{slot.quantity}</span>
                    <span className="sr-only">{slot.quantity} cópias</span>
                  </span>
                )}
                {isSelected && (
                  <span className="absolute inset-0 bg-violet-500/20 flex items-center justify-center">
                    <span className="w-6 h-6 bg-violet-600 rounded-full text-white text-xs flex items-center justify-center font-bold dark:bg-violet-500">✓</span>
                  </span>
                )}
              </button>
              </div>
            )
          })}
        </div>
      </BinderPage>
    )
  }

  const binderView = isPC
    ? <Binder left={renderFolha(firstFi, 'left')} right={renderFolha(firstFi + 1, 'right')} />
    : <Binder left={renderFolha(firstFi, 'single')} />

  const pagination = totalPages > 0 && (
    <div className="shrink-0 flex flex-col gap-1">
      <div className="superficie-vidro border border-white/70 rounded-xl flex flex-wrap items-center justify-center gap-2 py-2 px-2 dark:border-white/10 backdrop-blur-md">
        <button onClick={() => setCurrentPage(Math.max(page - 1, 1))} disabled={page <= 1}
          className="px-2 sm:px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">
          ◀ Anterior
        </button>
        <form onSubmit={e => { e.preventDefault(); const v = parseInt((e.currentTarget.elements.namedItem('p') as HTMLInputElement).value); if (!isNaN(v)) setCurrentPage(Math.min(Math.max(v, 1), totalPages)) }} className="flex items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">{isPC ? 'Páginas' : ''}</span>
          <input name="p" aria-label="Página" type="number" min="1" max={totalPages} value={page} key={page}
            onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setCurrentPage(v) }}
            onBlur={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setCurrentPage(Math.min(Math.max(v, 1), totalPages)) }}
            onWheel={e => e.currentTarget.blur()}
            className="w-16 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 shadow-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
          <span className="text-sm text-gray-500 dark:text-gray-400">de {totalPages}</span>
        </form>
        <button onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} disabled={page >= totalPages}
          className="px-2 sm:px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">
          Próxima ▶
        </button>
      </div>
    </div>
  )

  const addBtn = isOwner && !filters.active && (
    <button onClick={handleAddFolha} disabled={addingFolha}
      className="shrink-0 w-full py-3 border-2 border-dashed border-violet-200 rounded-2xl text-violet-500 font-semibold hover:border-violet-400 hover:text-violet-700 active:scale-95 transition-all disabled:opacity-50 dark:border-violet-400/40 dark:text-violet-400 dark:hover:text-violet-300">
      {addingFolha ? 'Adicionando…' : '+ Adicionar folha'}
    </button>
  )

  // ── PC layout ─────────────────────────────────────────────────────────────
  if (isPC) return (
    <div className="h-full overflow-hidden flex flex-col bg-por-do-sol">
      <header className="shrink-0 superficie-vidro shadow-sm backdrop-blur-md">
        <div className="px-3 py-3 flex flex-wrap items-center gap-2">
          <button onClick={() => navigate(`/ficharios?mode=${mode}`)} className="text-gray-400 hover:text-gray-600 transition-colors text-sm dark:text-gray-500 dark:hover:text-gray-300">← Voltar</button>
          {isOwner && editingName ? (
            <input
              autoFocus
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onBlur={commitRename}
              onKeyDown={handleRenameKeyDown}
              className="text-xl font-bold bg-transparent border-b-2 border-violet-400 focus:outline-none text-gray-900 dark:text-gray-100 min-w-0 w-48"
            />
          ) : (
            <h1
              className={`text-xl font-bold text-gray-900 dark:text-gray-100 ${canRename ? 'cursor-pointer hover:text-violet-600 dark:hover:text-violet-400' : ''}`}
              onClick={canRename ? startRename : undefined}
              title={canRename ? 'Clique para renomear' : undefined}
            >
              {displayName}
            </h1>
          )}
          {isOwner
            ? <>
                <button onClick={visibility.request} className="ml-auto text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">{fichario.is_public ? '🌐 Público' : '🔒 Privado'}</button>
                {!isInternal && <button onClick={() => { setDeleteFicharioError(''); setConfirmDelete(true) }} className="text-xs px-3 py-1 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 transition-colors dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-500/10">Excluir fichário</button>}
              </>
            : <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">Somente leitura</span>
          }
          {fichario.is_public && (
            <button onClick={handleCopyLink} className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">
              {copied ? '✓ Copiado!' : 'Copiar link'}
            </button>
          )}
          {isOwner && <ExportMenu kind="fichario" id={fichario.id} title={displayName} />}
          <LikeButton key={`l${fichario.id}`} target={{ type: 'fichario', id: fichario.id }} isPublic={fichario.is_public} />
          <CommentsButton key={`c${fichario.id}`} target={{ type: 'fichario', id: fichario.id }} ownerId={fichario.user_id} isPublic={fichario.is_public} />
        </div>
      </header>

      <div className="flex-1 overflow-hidden flex flex-col px-4 py-3 gap-3">
        <div className="shrink-0 superficie-vidro border border-white/70 rounded-xl px-4 py-2.5 flex items-center gap-4 flex-wrap dark:border-white/10 backdrop-blur-md">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato de cada folha:</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">{cols} × {rows} = {cols * rows} espaços · definido na criação</span>
          {isOwner && !isInternal && !mergeMode && !unmergeMode && <button onClick={() => setDuplicating(true)} className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">Duplicar com outro formato</button>}
          {!filters.active && valueBadge}
          {!mergeMode && !unmergeMode && filters.controls}
          {mergeControls}
        </div>

        {!mergeMode && !unmergeMode && filters.panel}
        {totalPages === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-400 text-sm dark:text-gray-500">{filters.active ? 'Nenhum espaço encontrado com esses filtros.' : isOwner ? 'Adicione a primeira folha abaixo.' : 'Nenhuma folha ainda.'}</p>
          </div>
        ) : (
          <div ref={areaRef} className="flex-1 min-h-0 overflow-auto">
            <div className="flex justify-center-safe items-start">{binderView}</div>
          </div>
        )}

        {pagination}
        {addBtn}
      </div>

      {deleteMsg && (
        <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-red-600 text-white text-sm shadow-lg dark:bg-red-500">{deleteMsg}</div>
      )}
      <ConfirmDialog {...visibility.dialogProps} />
      {duplicating && (
        <DuplicateFormatDialog fichario={fichario} userId={session?.user.id ?? ''} mode={mode} displayName={displayName} onClose={() => setDuplicating(false)} />
      )}
      {dragging && canMove && (
        <MoveDropPanel {...moveDestinations} onDrop={d => { setMoving({ ...dragging, key: d.key }); setDragging(null) }} />
      )}
      {moving && folhas[moving.fi]?.slots[moving.idx] && (
        <MoveCardDialog
          userId={session?.user.id ?? ''} sourceFichario={fichario}
          sourcePageId={folhas[moving.fi].id} sourceIdx={moving.idx} slot={folhas[moving.fi].slots[moving.idx] as Slot}
          destinations={moveDestinations.destinations} destError={moveDestinations.error} initialKey={moving.key}
          onMoved={handleMoved} onClose={() => setMoving(null)}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Excluir este fichário?"
        message={`"${displayName}" e todas as ${folhas.length} folha(s), com as imagens enviadas, serão apagados. Isso não pode ser desfeito.`}
        confirmLabel="Excluir fichário"
        busy={deletingFichario}
        busyLabel="Excluindo…"
        error={deleteFicharioError}
        onConfirm={handleDeleteFichario}
        onCancel={() => setConfirmDelete(false)}
      />
      {isPokedex && openSlotData?.image_url && <CardZoomViewer src={openSlotData.image_url} alt={openSlotData.name} onClose={() => setOpenSlot(null)} />}
      {!isPokedex && openSlotData && openSlot && openFolha && (
        <SlotModal
          slot={openSlotData}
          slotIdx={openSlot.idx}
          folha={openFolha}
          ficharioId={id}
          isOwner={isOwner}
          isExcess={isExcess}
          onClose={() => setOpenSlot(null)}
          onSave={(idx, data) => handleSaveSlot(openSlot.fi, idx, data)}
          onUnmerge={idx => handleUnmerge(openSlot.fi, idx)}
          onClear={idx => handleClearSlot(openSlot.fi, idx)}
          onBatchSaved={handleBatchSaved}
          onMove={canMove ? () => { setMoving({ fi: openSlot.fi, idx: openSlot.idx }); setOpenSlot(null) } : undefined}
        />
      )}
    </div>
  )

  // ── Mobile layout ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 sticky top-0 z-10 backdrop-blur-md">
        <div className="px-3 py-3 flex flex-wrap items-center gap-2">
          <button onClick={() => navigate(`/ficharios?mode=${mode}`)} className="text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors shrink-0 dark:text-gray-400 dark:hover:text-gray-200">← Voltar</button>
          {isOwner && editingName ? (
            <input
              autoFocus
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onBlur={commitRename}
              onKeyDown={handleRenameKeyDown}
              className="text-lg font-bold bg-transparent border-b-2 border-violet-400 focus:outline-none text-gray-900 dark:text-gray-100 flex-1 text-center min-w-0"
            />
          ) : (
            <h1
              className={`text-lg font-bold text-gray-900 flex-1 min-w-20 text-center truncate dark:text-gray-100 ${canRename ? 'cursor-pointer' : ''}`}
              onClick={canRename ? startRename : undefined}
              title={canRename ? 'Toque para renomear' : undefined}
            >
              {displayName}
            </h1>
          )}
          {isOwner
            ? <>
                <button onClick={visibility.request} className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 dark:border-white/15 dark:bg-white/5 dark:text-gray-300">{fichario.is_public ? '🌐' : '🔒'}</button>
                {!isInternal && <button onClick={() => { setDeleteFicharioError(''); setConfirmDelete(true) }} title="Excluir fichário" aria-label="Excluir fichário" className="shrink-0 text-xs px-2 py-1 rounded-lg border border-red-200 text-red-500 dark:border-red-400/40 dark:text-red-400">🗑️</button>}
              </>
            : <span className="shrink-0 text-xs text-gray-400 dark:text-gray-500">Leitura</span>
          }
          {fichario.is_public && (
            <button onClick={handleCopyLink} aria-label={copied ? 'Copiado!' : 'Copiar link'} className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:text-gray-300">
              {copied ? '✓' : '🔗'}
            </button>
          )}
          {isOwner && <ExportMenu kind="fichario" id={fichario.id} title={displayName} />}
          <LikeButton key={`l${fichario.id}`} target={{ type: 'fichario', id: fichario.id }} isPublic={fichario.is_public} />
          <CommentsButton key={`c${fichario.id}`} target={{ type: 'fichario', id: fichario.id }} ownerId={fichario.user_id} isPublic={fichario.is_public} compact />
        </div>
        <div className="border-t border-gray-100 bg-white/30 px-4 py-2 flex items-center gap-3 flex-wrap dark:border-white/10 dark:bg-white/5">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato:</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">{cols} × {rows} (fixo)</span>
          {isOwner && !isInternal && !mergeMode && !unmergeMode && <button onClick={() => setDuplicating(true)} className="text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">Duplicar com outro formato</button>}
          {!filters.active && valueBadge}
          {!mergeMode && !unmergeMode && filters.controls}
          {mergeControls}
        </div>
      </header>

      {!mergeMode && !unmergeMode && filters.panel}
      <div ref={areaRef} className="flex-1 p-2">
        {totalPages === 0 ? (
          <div className="flex items-center justify-center py-20">
            <p className="text-gray-400 text-sm dark:text-gray-500">{filters.active ? 'Nenhum espaço encontrado com esses filtros.' : isOwner ? 'Adicione a primeira folha abaixo.' : 'Nenhuma folha ainda.'}</p>
          </div>
        ) : <div className="flex justify-center-safe">{binderView}</div>}
      </div>

      <div className="shrink-0 px-4 pb-4 flex flex-col gap-3">
        {pagination}
        {addBtn}
      </div>

      {deleteMsg && (
        <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-red-600 text-white text-sm shadow-lg dark:bg-red-500">{deleteMsg}</div>
      )}
      <ConfirmDialog {...visibility.dialogProps} />
      {duplicating && (
        <DuplicateFormatDialog fichario={fichario} userId={session?.user.id ?? ''} mode={mode} displayName={displayName} onClose={() => setDuplicating(false)} />
      )}
      {dragging && canMove && (
        <MoveDropPanel {...moveDestinations} onDrop={d => { setMoving({ ...dragging, key: d.key }); setDragging(null) }} />
      )}
      {moving && folhas[moving.fi]?.slots[moving.idx] && (
        <MoveCardDialog
          userId={session?.user.id ?? ''} sourceFichario={fichario}
          sourcePageId={folhas[moving.fi].id} sourceIdx={moving.idx} slot={folhas[moving.fi].slots[moving.idx] as Slot}
          destinations={moveDestinations.destinations} destError={moveDestinations.error} initialKey={moving.key}
          onMoved={handleMoved} onClose={() => setMoving(null)}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Excluir este fichário?"
        message={`"${displayName}" e todas as ${folhas.length} folha(s), com as imagens enviadas, serão apagados. Isso não pode ser desfeito.`}
        confirmLabel="Excluir fichário"
        busy={deletingFichario}
        busyLabel="Excluindo…"
        error={deleteFicharioError}
        onConfirm={handleDeleteFichario}
        onCancel={() => setConfirmDelete(false)}
      />
      {isPokedex && openSlotData?.image_url && <CardZoomViewer src={openSlotData.image_url} alt={openSlotData.name} onClose={() => setOpenSlot(null)} />}
      {!isPokedex && openSlotData && openSlot && openFolha && (
        <SlotModal
          slot={openSlotData}
          slotIdx={openSlot.idx}
          folha={openFolha}
          ficharioId={id}
          isOwner={isOwner}
          isExcess={isExcess}
          onClose={() => setOpenSlot(null)}
          onSave={(idx, data) => handleSaveSlot(openSlot.fi, idx, data)}
          onUnmerge={idx => handleUnmerge(openSlot.fi, idx)}
          onClear={idx => handleClearSlot(openSlot.fi, idx)}
          onBatchSaved={handleBatchSaved}
          onMove={canMove ? () => { setMoving({ fi: openSlot.fi, idx: openSlot.idx }); setOpenSlot(null) } : undefined}
        />
      )}
    </div>
  )
}

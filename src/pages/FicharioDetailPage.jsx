import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import ThemeToggle from '../components/ThemeToggle'
import CameraScanner from '../components/CameraScanner'
import { useAuth } from '../contexts/AuthContext'
import { findCardsByName, findCardsByNumber, parseCardNumber, getCardDetails, fetchCardVariants } from '../lib/tcgdex'

const CARD_RATIO = 88 / 63
const HAS_CAMERA = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
const GAP = 8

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

function makeSlot() {
  return { occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null }
}
function makeSlots(cols, rows) {
  return Array.from({ length: cols * rows }, makeSlot)
}

function toRC(idx, cols) { return [Math.floor(idx / cols), idx % cols] }

function validateRect(selected, cols) {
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
function SlotModal({ slot, slotIdx, folha, ficharioId, isOwner, onClose, onSave, onUnmerge, onClear }) {
  const { session } = useAuth()
  const [imageUrl, setImageUrl] = useState(slot.image_url ?? '')
  const [collection, setCollection] = useState(slot.collection ?? '')
  const [language, setLanguage] = useState(slot.language ?? '')
  const [rarity, setRarity] = useState(slot.rarity ?? '')
  const [notes, setNotes] = useState(slot.notes ?? '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef(null)
  const isMerged = slot.colspan > 1 || slot.rowspan > 1

  // TCGdex search
  const [showTcg, setShowTcg] = useState(false)
  const [tcgText, setTcgText] = useState('')
  const [tcgResults, setTcgResults] = useState([])
  const [tcgStatus, setTcgStatus] = useState('idle')
  const [applyingCard, setApplyingCard] = useState(null)
  const [showCamera, setShowCamera] = useState(false)
  const [expandedCard, setExpandedCard] = useState(null)
  const [variants, setVariants] = useState([])
  const [loadingVariants, setLoadingVariants] = useState(false)

  const tcgQuery = parseCardNumber(tcgText)
  const tcgNameSearch = !tcgQuery && tcgText.trim().length >= 2 ? tcgText.trim() : null

  useEffect(() => {
    if (!tcgQuery && !tcgNameSearch) { setTcgResults([]); setTcgStatus('idle'); return }
    let cancelled = false
    setTcgStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const found = tcgQuery ? await findCardsByNumber(tcgQuery) : await findCardsByName(tcgNameSearch)
        if (!cancelled) { setTcgResults(found); setTcgStatus('done') }
      } catch {
        if (!cancelled) setTcgStatus('error')
      }
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [tcgQuery?.number, tcgQuery?.total, tcgNameSearch])

  async function applyCard(card) {
    setApplyingCard(card.id)
    try {
      const details = await getCardDetails(card)
      if (details.image_url) setImageUrl(details.image_url)
      if (details.collection) setCollection(details.collection)
      if (details.language) setLanguage(details.language)
      if (details.rarity) setRarity(details.rarity)
      if (details.notes) setNotes(details.notes)
      setShowTcg(false); setTcgText(''); setTcgResults([])
      setExpandedCard(null)
    } finally {
      setApplyingCard(null)
    }
  }

  async function expandCard(card) {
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

  async function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    const ext = file.name.split('.').pop()
    const path = `${session.user.id}/${ficharioId}/${folha.id}/${slotIdx}.${ext}`
    const { error } = await supabase.storage.from('slot-images').upload(path, file, { upsert: true })
    if (error) {
      alert(`Erro no upload: ${error.message}`)
    } else {
      setImageUrl(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/slot-images/${path}`)
    }
    setUploading(false)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    await onSave(slotIdx, {
      ...slot,
      occupied: true,
      image_url: imageUrl || null,
      collection: collection || null,
      language: language || null,
      rarity: rarity || null,
      notes: notes || null,
    })
    setSaving(false)
    onClose()
  }

  async function handleRemoveImage() {
    if (!imageUrl) return
    const match = imageUrl.match(/\/slot-images\/(.+)$/)
    if (match) await supabase.storage.from('slot-images').remove([match[1]])
    setImageUrl('')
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
                    setShowCamera(false)
                  }}
                  onClose={() => setShowCamera(false)}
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
                        <li key={card.id} className="rounded-lg border border-gray-100 dark:border-white/10 overflow-hidden">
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
                <img src={imageUrl} alt="Carta" className="w-32 rounded-xl shadow-sm object-contain" style={{ aspectRatio: '63/88' }} />
                {isOwner && (
                  <button type="button" onClick={handleRemoveImage} className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full text-xs hover:bg-red-600 flex items-center justify-center shadow">×</button>
                )}
              </div>
            ) : (
              <div className="w-32 mb-3 rounded-xl bg-gray-50 border-2 border-dashed border-gray-200 flex items-center justify-center dark:bg-white/5 dark:border-white/15" style={{ aspectRatio: '63/88' }}>
                <span className="text-gray-300 text-xs dark:text-gray-600">Sem foto</span>
              </div>
            )}
            {isOwner && (
              <>
                <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/10">
                  {uploading ? 'Enviando…' : imageUrl ? 'Trocar imagem' : 'Selecionar imagem'}
                </button>
              </>
            )}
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

          {isOwner && (
            <div className="flex flex-col gap-2 pt-2 border-t border-gray-100 dark:border-white/10">
              {/* Save */}
              <div className="flex gap-3">
                <button type="submit" disabled={saving || uploading}
                  className="flex-1 py-2.5 bg-violet-600 text-white font-semibold rounded-xl hover:bg-violet-700 transition-colors disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600">
                  {saving ? 'Salvando…' : 'Salvar'}
                </button>
                <button type="button" onClick={onClose}
                  className="flex-1 py-2.5 border border-gray-200 text-gray-600 font-semibold rounded-xl hover:bg-gray-50 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10">
                  Cancelar
                </button>
              </div>

              {/* Clear slot */}
              {slot.occupied && (
                <button type="button" onClick={() => { onClear(slotIdx); onClose() }}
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
export default function FicharioDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mode = searchParams.get('mode') || 'pc'
  const isPC = mode !== 'mobile'
  const { session } = useAuth()

  const [fichario, setFichario] = useState(null)
  const [folhas, setFolhas] = useState([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [addingFolha, setAddingFolha] = useState(false)
  const [deletingFolha, setDeletingFolha] = useState(false)
  const [deleteMsg, setDeleteMsg] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [mergeMode, setMergeMode] = useState(false)
  const [unmergeMode, setUnmergeMode] = useState(false)
  const [selected, setSelected] = useState([])
  const [openSlotIdx, setOpenSlotIdx] = useState(null)
  const [copied, setCopied] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')

  const mobileWrapRef = useRef(null)
  const [containerWidth, setContainerWidth] = useState(0)

  const isOwner = !!session?.user?.id && fichario?.user_id === session.user.id
  const cols = fichario?.cols ?? 3
  const rows = fichario?.rows ?? 3
  const totalPages = folhas.length
  const page = Math.min(Math.max(currentPage, 1), totalPages || 1)
  const folha = folhas[page - 1] ?? null
  const slots = folha?.slots ?? []
  const { valid: rectValid } = validateRect(selected, cols)

  useEffect(() => {
    if (isPC) return
    const el = mobileWrapRef.current
    if (!el) return
    const obs = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width))
    obs.observe(el)
    return () => obs.disconnect()
  }, [isPC, loading])

  const fluidCardWidth = containerWidth > 0 ? (containerWidth - GAP * (cols - 1)) / cols : 0
  const fluidCardHeight = fluidCardWidth * CARD_RATIO

  useEffect(() => {
    async function load() {
      const { data: fich } = await supabase
        .from('ficharios')
        .select('id, user_id, name, is_public, cols, rows, created_at')
        .eq('id', id)
        .single()
      if (!fich) { setNotFound(true); setLoading(false); return }
      if (!fich.is_public && fich.user_id !== session?.user?.id) { setNotFound(true); setLoading(false); return }
      const { data: fl } = await supabase
        .from('folhas')
        .select('id, position, slots')
        .eq('fichario_id', id)
        .order('position', { ascending: true })
      setFichario(fich)
      setFolhas(fl || [])
      setLoading(false)
    }
    load()
  }, [id, session?.user?.id])

  async function handleTogglePublic() {
    const next = !fichario.is_public
    const msg = next
      ? 'Tornar este fichário público? Qualquer pessoa com o link poderá ver.'
      : 'Tornar este fichário privado? O link deixará de funcionar.'
    if (!window.confirm(msg)) return
    const { data, error } = await supabase
      .from('ficharios')
      .update({ is_public: next })
      .eq('id', id)
      .select('is_public')
      .single()
    if (error || !data) { alert('Erro ao salvar visibilidade. Tente novamente.'); return }
    setFichario(prev => ({ ...prev, is_public: data.is_public }))
  }

  function handleCopyLink() {
    navigator.clipboard.writeText(`${window.location.origin}/ficharios/${id}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function startRename() {
    setNameInput(fichario.name)
    setEditingName(true)
  }

  async function commitRename() {
    const trimmed = nameInput.trim()
    setEditingName(false)
    if (!trimmed || trimmed === fichario.name) return
    await supabase.from('ficharios').update({ name: trimmed }).eq('id', id)
    setFichario(prev => ({ ...prev, name: trimmed }))
  }

  function handleRenameKeyDown(e) {
    if (e.key === 'Enter') commitRename()
    if (e.key === 'Escape') setEditingName(false)
  }

  async function handleChangeFormat(newCols, newRows) {
    const c = Math.max(1, Math.min(10, newCols))
    const r = Math.max(1, Math.min(20, newRows))
    if (folhas.length > 0) {
      if (!window.confirm(`Alterar o formato vai remover todas as ${folhas.length} folha(s) existentes. Continuar?`)) return
      await supabase.from('folhas').delete().eq('fichario_id', id)
      setFolhas([])
      setCurrentPage(1)
    }
    await supabase.from('ficharios').update({ cols: c, rows: r }).eq('id', id)
    setFichario(prev => ({ ...prev, cols: c, rows: r }))
    setSelected([])
    setMergeMode(false)
  }

  async function handleAddFolha() {
    setAddingFolha(true)
    const { data } = await supabase
      .from('folhas')
      .insert({ fichario_id: id, position: folhas.length, slots: makeSlots(cols, rows) })
      .select('id, position, slots')
      .single()
    if (data) {
      setFolhas(prev => {
        const next = [...prev, data]
        setCurrentPage(next.length)
        return next
      })
    }
    setAddingFolha(false)
  }

  const updateSlots = useCallback(async (folhaId, newSlots) => {
    setFolhas(prev => prev.map(f => f.id === folhaId ? { ...f, slots: newSlots } : f))
    await supabase.from('folhas').update({ slots: newSlots }).eq('id', folhaId)
  }, [])

  function handleSlotClick(idx) {
    if (!folha) return
    const slot = slots[idx]
    if (slot === null) return

    if (mergeMode && isOwner) {
      setSelected(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
      return
    }

    if (unmergeMode && isOwner) {
      const isMerged = slot.colspan > 1 || slot.rowspan > 1
      if (isMerged) handleUnmerge(idx)
      return
    }

    setOpenSlotIdx(idx)
  }

  async function handleSaveSlot(idx, updatedSlot) {
    if (!folha) return
    const newSlots = slots.map((s, i) => i === idx ? { ...(s ?? makeSlot()), ...updatedSlot } : s)
    await updateSlots(folha.id, newSlots)
  }

  async function handleClearSlot(idx) {
    if (!folha) return
    const slot = slots[idx]
    if (!slot) return
    // Remove image from storage if any
    if (slot.image_url) {
      const match = slot.image_url.match(/\/slot-images\/(.+)$/)
      if (match) await supabase.storage.from('slot-images').remove([match[1]])
    }
    const newSlots = slots.map((s, i) => i === idx ? { ...s, occupied: false, image_url: null, collection: null, language: null, rarity: null, notes: null } : s)
    await updateSlots(folha.id, newSlots)
  }

  function handleUnmerge(masterIdx) {
    if (!folha) return
    const master = slots[masterIdx]
    if (!master) return
    const [masterR, masterC] = toRC(masterIdx, cols)
    const newSlots = slots.map((s, i) => {
      if (i === masterIdx) return makeSlot()
      const [r, c] = toRC(i, cols)
      if (r >= masterR && r < masterR + master.rowspan && c >= masterC && c < masterC + master.colspan)
        return makeSlot()
      return s
    })
    updateSlots(folha.id, newSlots)
  }

  function handleConfirmMerge() {
    if (!folha || !rectValid) return
    const result = validateRect(selected, cols)
    if (!result.valid) return
    const { minR, minC, maxR, maxC } = result
    const colspan = maxC - minC + 1
    const rowspan = maxR - minR + 1
    const newSlots = slots.map((s, i) => {
      if (s === null) return null
      const [r, c] = toRC(i, cols)
      if (r < minR || r > maxR || c < minC || c > maxC) return s
      if (r === minR && c === minC) return { ...makeSlot(), colspan, rowspan }
      return null
    })
    updateSlots(folha.id, newSlots)
    setSelected([])
    setMergeMode(false)
    setUnmergeMode(false)
  }

  function isFolhaEmpty(s) {
    return s.every(slot => slot === null || (!slot.occupied && !slot.image_url && !slot.collection && !slot.language && !slot.rarity && !slot.notes))
  }

  async function handleDeleteFolha() {
    if (!folha) return
    if (!isFolhaEmpty(slots)) {
      setDeleteMsg('Esta folha tem conteúdo e não pode ser excluída.')
      setTimeout(() => setDeleteMsg(''), 3000)
      return
    }
    setDeletingFolha(true)
    await supabase.from('folhas').delete().eq('id', folha.id)
    const next = folhas.filter(f => f.id !== folha.id)
    setFolhas(next)
    setCurrentPage(p => Math.min(p, next.length || 1))
    setDeletingFolha(false)
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center text-gray-400 text-sm bg-por-do-sol dark:text-gray-500">Carregando…</div>
  )
  if (notFound) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-por-do-sol">
      <p className="text-gray-500 dark:text-gray-400">Fichário não encontrado.</p>
      <button onClick={() => navigate(`/ficharios?mode=${mode}`)} className="text-violet-600 font-semibold dark:text-violet-400">← Voltar</button>
    </div>
  )

  const openSlot = openSlotIdx !== null ? slots[openSlotIdx] : null

  // ── Reusable sub-elements ─────────────────────────────────────────────────

  const mergeControls = isOwner && folha && (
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
          <button onClick={() => { setSelected([]); setMergeMode(false) }}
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

  const slotGrid = (
    <div
      ref={isPC ? undefined : undefined}
      className={isPC ? 'grid gap-2' : 'grid'}
      style={isPC
        ? { gridTemplateColumns: `repeat(${cols}, 4cm)`, gridTemplateRows: `repeat(${rows}, 5.59cm)` }
        : { gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: fluidCardHeight > 0 ? `repeat(${rows}, ${fluidCardHeight}px)` : undefined, gap: `${GAP}px` }
      }
    >
      {slots.map((slot, idx) => {
        if (slot === null) return null
        const isMerged = slot.colspan > 1 || slot.rowspan > 1
        const isSelected = selected.includes(idx)
        const hasImage = !!slot.image_url
        const isOccupied = slot.occupied

        return (
          <button
            key={idx}
            onClick={() => handleSlotClick(idx)}
            style={{ gridColumn: `span ${slot.colspan}`, gridRow: `span ${slot.rowspan}` }}
            className={[
              'rounded-xl border-2 transition-all relative overflow-hidden',
              hasImage ? 'border-gray-300 bg-gray-100 dark:border-white/20 dark:bg-white/10'
                : isOccupied ? 'bg-violet-400 border-violet-500 shadow-sm dark:bg-violet-500/55'
                : isMerged ? 'bg-gray-50 border-dashed border-gray-300 dark:bg-white/5 dark:border-white/20'
                : 'superficie-vidro border-gray-200 backdrop-blur-md dark:border-white/15',
              isSelected ? 'ring-2 ring-violet-500 ring-offset-1 border-violet-400 dark:ring-offset-[#1C1B33]' : '',
              unmergeMode && isOwner && isMerged ? 'ring-2 ring-orange-400 ring-offset-1 border-orange-300 cursor-pointer hover:ring-orange-500 dark:ring-offset-[#1C1B33]' : '',
              mergeMode && isOwner ? 'cursor-pointer hover:ring-2 hover:ring-violet-300 hover:ring-offset-1' : '',
              !mergeMode && !unmergeMode ? 'cursor-pointer' : '',
            ].filter(Boolean).join(' ')}
          >
            {hasImage ? (
              <img src={slot.image_url} alt="" className="absolute inset-0 w-full h-full object-contain" />
            ) : (
              <span className={`absolute inset-[10%] rounded-lg border pointer-events-none ${isOccupied ? 'border-violet-300/50' : 'border-gray-100 dark:border-white/10'}`} />
            )}
            {isSelected && (
              <span className="absolute inset-0 bg-violet-500/20 flex items-center justify-center">
                <span className="w-6 h-6 bg-violet-600 rounded-full text-white text-xs flex items-center justify-center font-bold dark:bg-violet-500">✓</span>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )

  const pagination = totalPages > 0 && (
    <div className="shrink-0 flex flex-col gap-1">
      <div className="superficie-vidro border border-white/70 rounded-xl flex items-center justify-center gap-3 py-2 px-4 dark:border-white/10 backdrop-blur-md">
        <button onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} disabled={page <= 1}
          className="px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">
          ◀ Anterior
        </button>
        <form onSubmit={e => { e.preventDefault(); const v = parseInt(e.target.elements.p.value); if (!isNaN(v)) setCurrentPage(Math.min(Math.max(v, 1), totalPages)) }} className="flex items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">Folha</span>
          <input name="p" type="number" min="1" max={totalPages} value={page} key={page}
            onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setCurrentPage(v) }}
            onBlur={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setCurrentPage(Math.min(Math.max(v, 1), totalPages)) }}
            onWheel={e => e.target.blur()}
            className="w-16 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 shadow-sm bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
          <span className="text-sm text-gray-500 dark:text-gray-400">de {totalPages}</span>
        </form>
        <button onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} disabled={page >= totalPages}
          className="px-4 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">
          Próxima ▶
        </button>
        {isOwner && (
          <button onClick={handleDeleteFolha} disabled={deletingFolha}
            className="ml-2 px-3 py-1.5 text-sm border border-red-200 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-40 dark:border-red-400/40 dark:hover:text-red-400 dark:hover:bg-red-500/10">
            Excluir folha
          </button>
        )}
      </div>
      {deleteMsg && (
        <p className="text-xs text-center text-red-500 dark:text-red-400">{deleteMsg}</p>
      )}
    </div>
  )

  const addBtn = isOwner && (
    <button onClick={handleAddFolha} disabled={addingFolha}
      className="shrink-0 w-full py-3 border-2 border-dashed border-violet-200 rounded-2xl text-violet-500 font-semibold hover:border-violet-400 hover:text-violet-700 active:scale-95 transition-all disabled:opacity-50 dark:border-violet-400/40 dark:text-violet-400 dark:hover:text-violet-300">
      {addingFolha ? 'Adicionando…' : '+ Adicionar folha'}
    </button>
  )

  // ── PC layout ─────────────────────────────────────────────────────────────
  if (isPC) return (
    <div className="h-screen overflow-hidden flex flex-col bg-por-do-sol">
      <header className="shrink-0 superficie-vidro shadow-sm backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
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
              className={`text-xl font-bold text-gray-900 dark:text-gray-100 ${isOwner ? 'cursor-pointer hover:text-violet-600 dark:hover:text-violet-400' : ''}`}
              onClick={isOwner ? startRename : undefined}
              title={isOwner ? 'Clique para renomear' : undefined}
            >
              {fichario.name}
            </h1>
          )}
          {isOwner
            ? <button onClick={handleTogglePublic} className="ml-auto text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">{fichario.is_public ? '🌐 Público' : '🔒 Privado'}</button>
            : <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">Somente leitura</span>
          }
          {fichario.is_public && (
            <button onClick={handleCopyLink} className="text-xs px-3 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300">
              {copied ? '✓ Copiado!' : 'Copiar link'}
            </button>
          )}
          <ThemeToggle size="sm" />
        </div>
      </header>

      <div className="flex-1 overflow-hidden flex flex-col px-4 py-3 gap-3">
        <div className="shrink-0 superficie-vidro border border-white/70 rounded-xl px-4 py-2.5 flex items-center gap-4 flex-wrap dark:border-white/10 backdrop-blur-md">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato do fichário:</span>
          {isOwner ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-gray-500 dark:text-gray-400">Colunas</span>
              <input type="number" min="1" max="10" value={cols}
                onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) handleChangeFormat(v, rows) }}
                onWheel={e => e.target.blur()}
                className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
              <span className="text-gray-400 font-medium dark:text-gray-500">×</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">Linhas</span>
              <input type="number" min="1" max="20" value={rows}
                onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) handleChangeFormat(cols, v) }}
                onWheel={e => e.target.blur()}
                className="w-14 border border-gray-200 rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
              <span className="text-xs text-gray-400 dark:text-gray-500">= {cols * rows} espaços por folha</span>
            </div>
          ) : (
            <span className="text-xs text-gray-500 dark:text-gray-400">{cols} × {rows} = {cols * rows} espaços</span>
          )}
          {mergeControls}
        </div>

        {totalPages === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-400 text-sm dark:text-gray-500">{isOwner ? 'Adicione a primeira folha abaixo.' : 'Nenhuma folha ainda.'}</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto">
            <div className="flex justify-center items-start py-2">{slotGrid}</div>
          </div>
        )}

        {pagination}
        {addBtn}
      </div>

      {openSlot && (
        <SlotModal
          slot={openSlot}
          slotIdx={openSlotIdx}
          folha={folha}
          ficharioId={id}
          isOwner={isOwner}
          onClose={() => setOpenSlotIdx(null)}
          onSave={handleSaveSlot}
          onUnmerge={handleUnmerge}
          onClear={handleClearSlot}
        />
      )}
    </div>
  )

  // ── Mobile layout ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 sticky top-0 z-10 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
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
              className={`text-lg font-bold text-gray-900 flex-1 text-center truncate dark:text-gray-100 ${isOwner ? 'cursor-pointer' : ''}`}
              onClick={isOwner ? startRename : undefined}
              title={isOwner ? 'Toque para renomear' : undefined}
            >
              {fichario.name}
            </h1>
          )}
          {isOwner
            ? <button onClick={handleTogglePublic} className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 dark:border-white/15 dark:bg-white/5 dark:text-gray-300">{fichario.is_public ? '🌐' : '🔒'}</button>
            : <span className="shrink-0 text-xs text-gray-400 dark:text-gray-500">Leitura</span>
          }
          {fichario.is_public && (
            <button onClick={handleCopyLink} className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors dark:border-white/15 dark:bg-white/5 dark:text-gray-300">
              {copied ? '✓' : '🔗'}
            </button>
          )}
          <ThemeToggle size="sm" />
        </div>
        <div className="border-t border-gray-100 bg-white/30 px-4 py-2 flex items-center gap-3 flex-wrap dark:border-white/10 dark:bg-white/5">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato:</span>
          {isOwner ? (
            <div className="flex items-center gap-2 shrink-0">
              <input type="number" min="1" max="10" value={cols}
                onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) handleChangeFormat(v, rows) }}
                onWheel={e => e.target.blur()}
                className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
              <span className="text-gray-400 dark:text-gray-500">×</span>
              <input type="number" min="1" max="20" value={rows}
                onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) handleChangeFormat(cols, v) }}
                onWheel={e => e.target.blur()}
                className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40" />
              <span className="text-xs text-gray-400 dark:text-gray-500">= {cols * rows} espaços</span>
            </div>
          ) : (
            <span className="text-xs text-gray-500 dark:text-gray-400">{cols} × {rows}</span>
          )}
          {mergeControls}
        </div>
      </header>

      <div ref={mobileWrapRef} className="flex-1 p-2">
        {totalPages === 0 ? (
          <div className="flex items-center justify-center py-20">
            <p className="text-gray-400 text-sm dark:text-gray-500">{isOwner ? 'Adicione a primeira folha abaixo.' : 'Nenhuma folha ainda.'}</p>
          </div>
        ) : slotGrid}
      </div>

      <div className="shrink-0 px-4 pb-4 flex flex-col gap-3">
        {pagination}
        {addBtn}
      </div>

      {openSlot && (
        <SlotModal
          slot={openSlot}
          slotIdx={openSlotIdx}
          folha={folha}
          ficharioId={id}
          isOwner={isOwner}
          onClose={() => setOpenSlotIdx(null)}
          onSave={handleSaveSlot}
          onUnmerge={handleUnmerge}
          onClear={handleClearSlot}
        />
      )}
    </div>
  )
}

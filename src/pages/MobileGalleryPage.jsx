import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import pokemonData from '../data/pokemon.json'
import { supabase } from '../lib/supabase'
import ThemeToggle from '../components/ThemeToggle'
import FilterPanel from '../components/FilterPanel'
import PokemonCard from '../components/PokemonCard'
import CardSearch from '../components/CardSearch'
import CameraScanner from '../components/CameraScanner'
import { useAuth } from '../contexts/AuthContext'
import { useUserSettings } from '../hooks/useUserSettings'

const HAS_CAMERA = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const CARD_RATIO = 88 / 63
const EXTRA_COLS = 3

function toRC(idx) { return [Math.floor(idx / EXTRA_COLS), idx % EXTRA_COLS] }

function validateRect(selected) {
  if (selected.length < 2) return { valid: false }
  const rcs = selected.map(toRC)
  const minR = Math.min(...rcs.map(([r]) => r))
  const maxR = Math.max(...rcs.map(([r]) => r))
  const minC = Math.min(...rcs.map(([, c]) => c))
  const maxC = Math.max(...rcs.map(([, c]) => c))
  if (selected.length !== (maxR - minR + 1) * (maxC - minC + 1)) return { valid: false }
  return { valid: true, minR, minC, maxR, maxC }
}

function ExtraFolhaCard({ folha, folhaIdx, onToggle, onMerge, onUnmerge, onDelete }) {
  const [mergeMode, setMergeMode] = useState(false)
  const [selected, setSelected] = useState([])
  const { valid: rectValid } = validateRect(selected)

  function handleClick(si) {
    const slot = folha[si]
    if (mergeMode) {
      if (slot === null) return
      setSelected(prev => prev.includes(si) ? prev.filter(i => i !== si) : [...prev, si])
      return
    }
    if (slot === null) return
    if (slot.colspan > 1 || slot.rowspan > 1) {
      onUnmerge(folhaIdx, si, slot)
    } else {
      onToggle(folhaIdx, si)
    }
  }

  function confirmMerge() {
    const result = validateRect(selected)
    if (!result.valid) return
    onMerge(folhaIdx, selected, result)
    setSelected([])
    setMergeMode(false)
  }

  return (
    <div className="superficie-vidro border border-gray-200 rounded-xl p-3 backdrop-blur-md dark:border-white/15">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-gray-400 dark:text-gray-500">Folha extra {folhaIdx + 1}</p>
        {!mergeMode ? (
          <div className="flex items-center gap-2">
            <button onClick={() => setMergeMode(true)} className="text-xs px-2 py-0.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 transition-colors dark:bg-white/10 dark:hover:bg-white/15 dark:text-gray-400">Mesclar</button>
            <button onClick={() => onDelete(folhaIdx)} className="text-xs px-2 py-0.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors dark:hover:text-red-400 dark:hover:bg-red-500/10">Excluir</button>
          </div>
        ) : (
          <div className="flex gap-2 items-center">
            {selected.length >= 2 && !rectValid && <span className="text-xs text-red-400">Retângulo</span>}
            <button onClick={confirmMerge} disabled={!rectValid} className="text-xs px-2 py-0.5 rounded-lg bg-violet-600 text-white disabled:opacity-40 hover:bg-violet-700 transition-colors dark:bg-violet-500 dark:hover:bg-violet-600">Confirmar</button>
            <button onClick={() => { setSelected([]); setMergeMode(false) }} className="text-xs px-2 py-0.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 transition-colors dark:bg-white/10 dark:hover:bg-white/15 dark:text-gray-400">Cancelar</button>
          </div>
        )}
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${EXTRA_COLS}, 1fr)` }}>
        {folha.map((slot, si) => slot === null ? null : (
          <button
            key={si}
            onClick={() => handleClick(si)}
            style={{ gridColumn: `span ${slot.colspan}`, gridRow: `span ${slot.rowspan}`, aspectRatio: `${63 * slot.colspan} / ${88 * slot.rowspan}` }}
            className={[
              'rounded-lg border-2 transition-colors relative overflow-hidden',
              slot.occupied ? 'bg-violet-400 border-violet-500 dark:bg-violet-500/55' : 'superficie-vidro border-gray-200 hover:border-violet-300 backdrop-blur-md dark:border-white/15',
              selected.includes(si) ? 'ring-2 ring-violet-500 ring-offset-1 dark:ring-offset-[#1C1B33]' : '',
            ].filter(Boolean).join(' ')}
          >
            <span className={`absolute inset-[10%] rounded-md border pointer-events-none ${slot.occupied ? 'border-violet-300/50' : 'border-gray-100 dark:border-white/10'}`} />
          </button>
        ))}
      </div>
    </div>
  )
}

export default function MobileGalleryPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [userSettings, updateUserSettings] = useUserSettings(session?.user?.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const [cardMap, setCardMap] = useState({})
  const [collections, setCollections] = useState([])
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)
  const contentRef = useRef(null)
  const [containerWidth, setContainerWidth] = useState(0)

  const [extraFicharioId, setExtraFicharioId] = useState(null)
  const [extraFolhas, setExtraFolhas] = useState([])
  const [extraIsPublic, setExtraIsPublic] = useState(false)
  const [showScanner, setShowScanner] = useState(false)

  useEffect(() => {
    const MARKER = '__pokedex_extra__'
    const LEGACY_KEY = `pokedex-folhas-${session.user.id}`
    async function initExtra() {
      let { data: fich } = await supabase
        .from('ficharios')
        .select('id, is_public')
        .eq('user_id', session.user.id)
        .eq('name', MARKER)
        .maybeSingle()
      let isNew = false
      if (!fich) {
        const { data } = await supabase
          .from('ficharios')
          .insert({ user_id: session.user.id, name: MARKER, is_public: false, cols: 3, rows: 3 })
          .select('id, is_public')
          .single()
        fich = data
        isNew = true
      }
      if (!fich) return
      setExtraFicharioId(fich.id)
      setExtraIsPublic(fich.is_public ?? false)
      if (isNew) {
        try {
          const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]')
          if (Array.isArray(legacy) && legacy.length > 0) {
            const { data: migrated } = await supabase
              .from('folhas')
              .insert(legacy.map((slots, i) => ({ fichario_id: fich.id, position: i, slots })))
              .select('id, position, slots')
            setExtraFolhas(migrated || [])
            localStorage.removeItem(LEGACY_KEY)
            return
          }
        } catch {}
      }
      const { data: fl } = await supabase
        .from('folhas')
        .select('id, position, slots')
        .eq('fichario_id', fich.id)
        .order('position', { ascending: true })
      setExtraFolhas(fl || [])
    }
    initExtra()
  }, [session.user.id])

  async function addFolha() {
    if (!extraFicharioId) return
    const newSlots = Array.from({ length: EXTRA_COLS * 3 }, () => ({ occupied: false, colspan: 1, rowspan: 1 }))
    const { data } = await supabase
      .from('folhas')
      .insert({ fichario_id: extraFicharioId, position: extraFolhas.length, slots: newSlots })
      .select('id, position, slots')
      .single()
    if (data) setExtraFolhas(prev => [...prev, data])
  }
  async function toggleSlot(fi, si) {
    const f = extraFolhas[fi]
    const newSlots = f.slots.map((s, j) => j !== si ? s : { ...s, occupied: !s.occupied })
    setExtraFolhas(prev => prev.map((item, i) => i !== fi ? item : { ...item, slots: newSlots }))
    await supabase.from('folhas').update({ slots: newSlots }).eq('id', f.id)
  }
  async function mergeSlots(fi, selectedIndices, { minR, minC, maxR, maxC }) {
    const f = extraFolhas[fi]
    const colspan = maxC - minC + 1
    const rowspan = maxR - minR + 1
    const newSlots = f.slots.map((s, si) => {
      if (s === null) return null
      const [r, c] = toRC(si)
      if (r < minR || r > maxR || c < minC || c > maxC) return s
      if (r === minR && c === minC) return { occupied: false, colspan, rowspan }
      return null
    })
    setExtraFolhas(prev => prev.map((item, i) => i !== fi ? item : { ...item, slots: newSlots }))
    await supabase.from('folhas').update({ slots: newSlots }).eq('id', f.id)
  }
  async function unmergeSlots(fi, masterIdx, masterSlot) {
    const f = extraFolhas[fi]
    const [masterR, masterC] = toRC(masterIdx)
    const newSlots = f.slots.map((s, si) => {
      const [r, c] = toRC(si)
      if (si === masterIdx) return { occupied: false, colspan: 1, rowspan: 1 }
      if (r >= masterR && r < masterR + masterSlot.rowspan && c >= masterC && c < masterC + masterSlot.colspan)
        return { occupied: false, colspan: 1, rowspan: 1 }
      return s
    })
    setExtraFolhas(prev => prev.map((item, i) => i !== fi ? item : { ...item, slots: newSlots }))
    await supabase.from('folhas').update({ slots: newSlots }).eq('id', f.id)
  }
  async function deleteExtraFolha(fi) {
    const f = extraFolhas[fi]
    setExtraFolhas(prev => prev.filter((_, i) => i !== fi))
    await supabase.from('folhas').delete().eq('id', f.id)
  }
  async function handleToggleExtraPublic() {
    if (!extraFicharioId) return
    const next = !extraIsPublic
    const msg = next
      ? 'Tornar sua Pokédex pública? Qualquer pessoa com o link poderá ver.'
      : 'Tornar sua Pokédex privada? O link deixará de funcionar.'
    if (!window.confirm(msg)) return
    const { data, error } = await supabase
      .from('ficharios')
      .update({ is_public: next })
      .eq('id', extraFicharioId)
      .select('is_public')
      .single()
    if (error || !data) { alert('Erro ao salvar visibilidade. Tente novamente.'); return }
    setExtraIsPublic(data.is_public)
  }

  const savedCols = userSettings.mobile?.cols ?? 2
  const savedRows = userSettings.mobile?.rows ?? 4
  const cols = Math.max(1, Math.min(10, parseInt(searchParams.get('cols') || String(savedCols))))
  const rows = Math.max(1, Math.min(20, parseInt(searchParams.get('rows') || String(savedRows))))
  const perPage = cols * rows
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'))

  useEffect(() => {
    if (!contentRef.current) return
    const obs = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width))
    obs.observe(contentRef.current)
    return () => obs.disconnect()
  }, [])

  const GAP = 8
  const cardWidth = containerWidth > 0 ? (containerWidth - GAP * (cols - 1)) / cols : 0
  const cardHeight = cardWidth * CARD_RATIO

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('cards').select('pokemon_id, image_url, collection, is_featured')
      const map = {}
      const colSet = new Set()
      data?.forEach(c => {
        if (c.collection) colSet.add(c.collection)
        if (c.is_featured) map[c.pokemon_id] = { imageUrl: c.image_url, collection: c.collection }
        else if (!map[c.pokemon_id]) map[c.pokemon_id] = { imageUrl: null, collection: c.collection }
      })
      setCardMap(map)
      setCollections([...colSet].sort())
      setLoading(false)
    }
    load()
  }, [])

  const minNum = parseInt(searchParams.get('min') || '1')
  const maxNum = parseInt(searchParams.get('max') || '1025')
  const region = searchParams.get('region') || ''
  const collection = searchParams.get('collection') || ''
  const status = searchParams.get('status') || 'all'
  const hasActiveFilters = region || collection || status !== 'all' || minNum !== 1 || maxNum !== 1025

  const filtered = useMemo(() => pokemonData.filter(p => {
    if (p.id < minNum || p.id > maxNum) return false
    if (region && p.region !== region) return false
    const card = cardMap[p.id]
    if (status === 'registered' && !card) return false
    if (status === 'unregistered' && card) return false
    if (collection && card?.collection !== collection) return false
    return true
  }), [cardMap, minNum, maxNum, region, collection, status])

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, totalPages)
  const pageItems = useMemo(() => filtered.slice((currentPage - 1) * perPage, currentPage * perPage), [filtered, currentPage, perPage])

  const setPage = p => {
    const next = new URLSearchParams(searchParams)
    next.set('page', String(Math.max(1, Math.min(p, totalPages))))
    setSearchParams(next)
  }
  const setGridFormat = (c, r) => {
    const cc = Math.max(1, Math.min(10, c)); const rr = Math.max(1, Math.min(20, r))
    updateUserSettings({ mobile: { cols: cc, rows: rr } })
    const next = new URLSearchParams(searchParams)
    next.set('cols', String(cc)); next.set('rows', String(rr)); next.set('page', '1')
    setSearchParams(next)
  }
  const setFilterParams = next => { next.delete('page'); setSearchParams(next) }

  function handleCardScanned(prefill) {
    setShowScanner(false)
    if (prefill?.pokemonId) {
      navigate(`/pokemon/${prefill.pokemonId}`, { state: { prefill } })
    } else {
      alert('Carta identificada, mas não encontrada na Pokédex. Tente buscar pelo nome manualmente.')
    }
  }

  return (
    <div className="min-h-screen bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 sticky top-0 z-10 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate('/ficharios?mode=mobile')} className="text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors shrink-0 dark:text-gray-400 dark:hover:text-gray-200">← Voltar</button>
          <h1 className="text-lg font-bold text-gray-900 flex-1 text-center dark:text-gray-100">Pokédex Mobile</h1>
          <span className="text-sm text-gray-400 shrink-0 dark:text-gray-500">{loading ? '...' : `${filtered.length} / 1025`}</span>
          {extraFicharioId && (
            <>
              <button
                onClick={handleToggleExtraPublic}
                className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-600 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
              >
                {extraIsPublic ? '🌐' : '🔒'}
              </button>
              {extraIsPublic && (
                <button
                  onClick={() => navigator.clipboard.writeText(`${window.location.origin}/ficharios/${extraFicharioId}`)}
                  className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-600 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
                >
                  Link
                </button>
              )}
            </>
          )}
          <button onClick={() => setShowFilters(v => !v)} className={`shrink-0 text-sm font-medium px-3 py-1 rounded-lg border transition-colors ${showFilters ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-500' : 'text-gray-600 border-gray-300 hover:bg-gray-100 dark:text-gray-300 dark:border-white/20 dark:hover:bg-white/10'}`}>
            Filtros {hasActiveFilters ? '●' : ''}
          </button>
          <ThemeToggle size="sm" />
        </div>

        {showFilters && (
          <div className="border-t border-gray-100 px-4 py-3 dark:border-white/10">
            <FilterPanel searchParams={searchParams} setSearchParams={setFilterParams} collections={collections} hasActiveFilters={!!hasActiveFilters}
              onClear={() => { const next = new URLSearchParams(); next.set('cols', String(cols)); next.set('rows', String(rows)); setSearchParams(next) }}
            />
          </div>
        )}

        <div className="border-t border-gray-100 bg-white/30 px-4 py-2 flex items-center gap-3 overflow-x-auto dark:border-white/10 dark:bg-white/5">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato:</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-gray-500 dark:text-gray-400">Colunas</span>
            <input type="number" min="1" max="10" value={cols} onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(v, rows) }} onWheel={e => e.target.blur()} className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
            <span className="text-gray-400 dark:text-gray-500">×</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Linhas</span>
            <input type="number" min="1" max="20" value={rows} onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(cols, v) }} onWheel={e => e.target.blur()} className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
            <span className="text-xs text-gray-400 shrink-0 dark:text-gray-500">= {perPage} por pág.</span>
          </div>
        </div>
      </header>

      <div ref={contentRef} className="flex-1 p-2 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-gray-400 text-sm dark:text-gray-500">Carregando...</div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-gray-400 py-16 text-sm dark:text-gray-500">Nenhum Pokémon encontrado com esses filtros.</p>
        ) : (
          <>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: `${GAP}px` }}>
              {pageItems.map(pokemon => (
                <div key={pokemon.id} style={{ height: cardHeight > 0 ? `${cardHeight}px` : undefined }}>
                  <PokemonCard pokemon={pokemon} imageUrl={cardMap[pokemon.id]?.imageUrl} hasCard={!!cardMap[pokemon.id]} />
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-center gap-3 py-2 px-4 superficie-vidro border border-white/70 rounded-xl dark:border-white/10 backdrop-blur-md">
                <button onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1} className="px-3 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">◀</button>
                <span className="text-sm text-gray-500 dark:text-gray-400">{currentPage} / {totalPages}</span>
                <button onClick={() => setPage(currentPage + 1)} disabled={currentPage >= totalPages} className="px-3 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10">▶</button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Extra blank folhas */}
      <div className="px-2 pb-2 flex flex-col gap-3">
        {extraFolhas.map((folha, fi) => (
          <ExtraFolhaCard key={folha.id} folha={folha.slots} folhaIdx={fi} onToggle={toggleSlot} onMerge={mergeSlots} onUnmerge={unmergeSlots} onDelete={deleteExtraFolha} />
        ))}
        <button
          onClick={addFolha}
          className="w-full py-2.5 border-2 border-dashed border-violet-200 rounded-2xl text-violet-500 font-semibold hover:border-violet-400 hover:text-violet-700 active:scale-95 transition-all dark:border-violet-400/40 dark:text-violet-400 dark:hover:text-violet-300"
        >
          + Adicionar folha extra
        </button>
      </div>

      <div className="h-20 shrink-0" />
      {HAS_CAMERA && (
        <button
          onClick={() => setShowScanner(true)}
          className="fixed bottom-20 left-4 z-10 w-12 h-12 rounded-full bg-violet-600 text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform dark:bg-violet-500"
        >
          📷
        </button>
      )}
      <CardSearch />
      {showScanner && (
        <CameraScanner
          onCardScanned={handleCardScanned}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  )
}

import { copyPublicLink } from '../lib/publicLink'
import type { CardDetails } from '../lib/tcgdex.ts'
import type { Slot, SlotList } from '../types/binder.ts'
import type { Pokemon } from '../lib/galleryFilters.ts'
import { asJson, slotsOf } from '../lib/ficharios'

// Folha extra da Pokédex como a tela guarda (slots já convertidos do JSON do banco)
const toExtra = (row: { id: string; position: number; slots: unknown }) => ({ id: row.id, position: row.position, slots: slotsOf(row.slots as never) })
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FilterPanel from '../components/FilterPanel'
import PokemonCard from '../components/PokemonCard'
import CameraScanner from '../components/CameraScanner'
import { POKEDEX_DESTINATION } from '../lib/batchSave'
import { useSession } from '../contexts/AuthContext'
import { useUserSettings } from '../hooks/useUserSettings'
import { usePreloadImages } from '../hooks/usePreloadImages'
import { usePokedexCards } from '../hooks/usePokedexCards'
import { cardThumb } from '../lib/images'
import { PLACEHOLDER_URL } from '../lib/supabase'
import { useFicharioVisibility } from '../hooks/useFicharioVisibility'
import ConfirmDialog from '../components/ConfirmDialog'
import { getOrCreateInternal, POKEDEX_EXTRA } from '../lib/ficharios'
import Binder, { BinderPage, EmptyPocket, binderChromeW, contentBox } from '../components/Binder'

const HAS_CAMERA = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const CARD_RATIO = 88 / 63
const EXTRA_COLS = 3

type ExtraFolha = { id: string; position: number; slots: SlotList }
type Rect = { minR: number; minC: number; maxR: number; maxC: number }

function toRC(idx: number): [number, number] { return [Math.floor(idx / EXTRA_COLS), idx % EXTRA_COLS] }

function validateRect(selected: number[]): { valid: false } | ({ valid: true } & Rect) {
  if (selected.length < 2) return { valid: false }
  const rcs = selected.map(toRC)
  const minR = Math.min(...rcs.map(([r]) => r))
  const maxR = Math.max(...rcs.map(([r]) => r))
  const minC = Math.min(...rcs.map(([, c]) => c))
  const maxC = Math.max(...rcs.map(([, c]) => c))
  if (selected.length !== (maxR - minR + 1) * (maxC - minC + 1)) return { valid: false }
  return { valid: true, minR, minC, maxR, maxC }
}

function ExtraFolhaCard({ folha, folhaIdx, onToggle, onMerge, onUnmerge, onDelete }: {
  folha: SlotList; folhaIdx: number; onToggle: (fi: number, si: number) => void; onMerge: (fi: number, selected: number[], rect: Rect) => void
  onUnmerge: (fi: number, masterIdx: number, masterSlot: Slot) => void; onDelete: (fi: number) => void
}) {
  const [mergeMode, setMergeMode] = useState(false)
  const [selected, setSelected] = useState<number[]>([])
  const { valid: rectValid } = validateRect(selected)

  function handleClick(si: number) {
    const slot = folha[si]
    if (mergeMode) {
      if (slot === null) return
      setSelected(prev => prev.includes(si) ? prev.filter(i => i !== si) : [...prev, si])
      return
    }
    if (slot === null) return
    if ((slot.colspan ?? 1) > 1 || (slot.rowspan ?? 1) > 1) {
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
            style={{ gridColumn: `span ${slot.colspan}`, gridRow: `span ${slot.rowspan}`, aspectRatio: `${63 * (slot.colspan ?? 1)} / ${88 * (slot.rowspan ?? 1)}` }}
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
  const session = useSession()
  const [userSettings, updateUserSettings] = useUserSettings(session?.user?.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const { cardMap, collections, loading, filtered, hasActiveFilters } = usePokedexCards(session.user.id, searchParams) // relê a cada 15 s
  const [showFilters, setShowFilters] = useState(false)
  const contentRef = useRef(null)
  const [containerWidth, setContainerWidth] = useState(0)

  const [extraFicharioId, setExtraFicharioId] = useState<string | null>(null)
  const [extraFolhas, setExtraFolhas] = useState<ExtraFolha[]>([])
  const [extraIsPublic, setExtraIsPublic] = useState(false)
  const [extraError, setExtraError] = useState('')

  function flashExtra(msg: string) {
    setExtraError(msg)
    setTimeout(() => setExtraError(''), 5000)
  }
  const [showScanner, setShowScanner] = useState(false)

  useEffect(() => {
    const LEGACY_KEY = `pokedex-folhas-${session.user.id}`
    async function initExtra() {
      const { fichario: fich, isNew, error } = await getOrCreateInternal(session.user.id, POKEDEX_EXTRA)
      if (error || !fich) { console.warn('Não foi possível carregar a Pokédex:', error); return }
      setExtraFicharioId(fich.id)
      setExtraIsPublic(fich.is_public ?? false)
      if (isNew) {
        try {
          const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]')
          if (Array.isArray(legacy) && legacy.length > 0) {
            const { data: migrated, error: migErr } = await supabase
              .from('folhas')
              .insert(legacy.map((slots, i) => ({ fichario_id: fich.id, position: i, slots })))
              .select('id, position, slots')
            // Só apaga a cópia local se as folhas foram gravadas no banco
            if (!migErr && migrated?.length) {
              setExtraFolhas(migrated.map(toExtra))
              localStorage.removeItem(LEGACY_KEY)
              return
            }
            console.warn('Folhas antigas não migradas, mantidas no navegador:', migErr?.message)
          }
        } catch (err) {
          console.warn('Não foi possível ler as folhas antigas do navegador:', err)
        }
      }
      const { data: fl, error: flErr } = await supabase
        .from('folhas')
        .select('id, position, slots')
        .eq('fichario_id', fich.id)
        .order('position', { ascending: true })
      if (flErr) flashExtra(`Não foi possível carregar as folhas extras. ${flErr.message}`)
      else setExtraFolhas((fl || []).map(toExtra))
    }
    initExtra()
  }, [session.user.id])

  async function addFolha() {
    if (!extraFicharioId) return
    const newSlots: SlotList = Array.from({ length: EXTRA_COLS * 3 }, () => ({ occupied: false, colspan: 1, rowspan: 1 }))
    const position = extraFolhas.reduce((max, f) => Math.max(max, f.position), -1) + 1
    const { data, error } = await supabase
      .from('folhas')
      .insert({ fichario_id: extraFicharioId, position, slots: asJson(newSlots) })
      .select('id, position, slots')
      .single()
    if (error || !data) { flashExtra(`Não foi possível adicionar a folha. ${error?.message ?? ''}`); return }
    setExtraFolhas(prev => [...prev, toExtra(data)])
  }
  // Grava otimista e volta ao estado anterior se o banco recusar
  async function saveExtraSlots(folha: ExtraFolha, newSlots: SlotList) {
    setExtraFolhas(prev => prev.map(item => item.id !== folha.id ? item : { ...item, slots: newSlots }))
    const { data, error } = await supabase.from('folhas').update({ slots: asJson(newSlots) }).eq('id', folha.id).select('id')
    if (!error && data?.length) return
    setExtraFolhas(prev => prev.map(item => item.id !== folha.id ? item : { ...item, slots: folha.slots }))
    flashExtra(`Não foi possível salvar a folha. ${error?.message ?? 'O banco não confirmou a alteração.'}`)
  }
  async function toggleSlot(fi: number, si: number) {
    const f = extraFolhas[fi]
    const newSlots = f.slots.map((s, j) => j !== si || !s ? s : { ...s, occupied: !s.occupied })
    await saveExtraSlots(f, newSlots)
  }
  async function mergeSlots(fi: number, selectedIndices: number[], { minR, minC, maxR, maxC }: Rect) {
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
    await saveExtraSlots(f, newSlots)
  }
  async function unmergeSlots(fi: number, masterIdx: number, masterSlot: Slot) {
    const f = extraFolhas[fi]
    const [masterR, masterC] = toRC(masterIdx)
    const newSlots = f.slots.map((s, si) => {
      const [r, c] = toRC(si)
      if (si === masterIdx) return { occupied: false, colspan: 1, rowspan: 1 }
      if (r >= masterR && r < masterR + (masterSlot.rowspan ?? 1) && c >= masterC && c < masterC + (masterSlot.colspan ?? 1))
        return { occupied: false, colspan: 1, rowspan: 1 }
      return s
    })
    await saveExtraSlots(f, newSlots)
  }
  async function deleteExtraFolha(fi: number) {
    const f = extraFolhas[fi]
    setExtraFolhas(prev => prev.filter(item => item.id !== f.id))
    const { data, error } = await supabase.from('folhas').delete().eq('id', f.id).select('id')
    if (!error && data?.length) return
    // Recoloca a folha no lugar original
    setExtraFolhas(prev => [...prev, f].sort((a, b) => a.position - b.position))
    flashExtra(`Não foi possível excluir a folha. ${error?.message ?? ''}`)
  }
  const visibility = useFicharioVisibility({
    ficharioId: extraFicharioId,
    isPublic: extraIsPublic,
    onSaved: setExtraIsPublic,
    nome: 'sua Pokédex',
    publicMessage: 'Qualquer pessoa com o link poderá ver as cartas em destaque e as folhas extras, mesmo com seu perfil privado.',
    feminino: true,
  })

  const savedCols = userSettings.mobile?.cols ?? 2
  const savedRows = userSettings.mobile?.rows ?? 4
  const cols = Math.max(1, Math.min(10, parseInt(searchParams.get('cols') || String(savedCols))))
  const rows = Math.max(1, Math.min(20, parseInt(searchParams.get('rows') || String(savedRows))))
  const perPage = cols * rows
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'))

  useEffect(() => {
    if (!contentRef.current) return
    setContainerWidth(contentBox(contentRef.current).w) // mede já ao montar, sem esperar o ResizeObserver
    const obs = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width))
    obs.observe(contentRef.current)
    return () => obs.disconnect()
  }, [])

  const GAP = 8
  const cardWidth = containerWidth > 0 ? (containerWidth - binderChromeW(1) - GAP * (cols - 1)) / cols : 0
  const cardHeight = cardWidth * CARD_RATIO


  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, totalPages)
  const pageItems = useMemo(() => filtered.slice((currentPage - 1) * perPage, currentPage * perPage), [filtered, currentPage, perPage])

  // Pré-carrega as imagens da próxima página (e depois da anterior) para a virada ser instantânea
  const imageFor = (pokemon: Pokemon) => cardThumb(cardMap[pokemon.id]?.imageUrl, cardWidth) || PLACEHOLDER_URL(pokemon.id)
  const pageAt = (p: number) => (p < 1 || p > totalPages) ? [] : filtered.slice((p - 1) * perPage, p * perPage)
  usePreloadImages(loading ? [] : [...pageAt(currentPage + 1), ...pageAt(currentPage - 1)].map(imageFor))

  const setPage = (p: number) => {
    const next = new URLSearchParams(searchParams)
    next.set('page', String(Math.max(1, Math.min(p, totalPages))))
    setSearchParams(next)
  }
  const setGridFormat = (c: number, r: number) => {
    const cc = Math.max(1, Math.min(10, c)); const rr = Math.max(1, Math.min(20, r))
    updateUserSettings({ mobile: { cols: cc, rows: rr } })
    const next = new URLSearchParams(searchParams)
    next.set('cols', String(cc)); next.set('rows', String(rr)); next.set('page', '1')
    setSearchParams(next)
  }
  const setFilterParams = (next: URLSearchParams) => { next.delete('page'); setSearchParams(next, { replace: true }) }

  function handleCardScanned(prefill: CardDetails) {
    setShowScanner(false)
    if (prefill?.pokemonId) {
      navigate(`/pokemon/${prefill.pokemonId}`, { state: { prefill } })
    } else {
      alert('Carta identificada, mas não encontrada na Pokédex. Tente buscar pelo nome manualmente.')
    }
  }

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 sticky top-0 z-10 backdrop-blur-md">
        <div className="px-3 py-2 flex flex-wrap items-center gap-2">
          <button onClick={() => navigate('/ficharios?mode=mobile')} className="text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors shrink-0 dark:text-gray-400 dark:hover:text-gray-200">← Voltar</button>
          <h1 className="text-lg font-bold text-gray-900 flex-1 text-center dark:text-gray-100">Pokédex Mobile</h1>
          <span className="text-sm text-gray-400 shrink-0 dark:text-gray-500">{loading ? '...' : `${filtered.length} / 1025`}</span>
          {extraFicharioId && (
            <>
              <button
                onClick={visibility.request}
                className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-600 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
              >
                {extraIsPublic ? '🌐' : '🔒'}
              </button>
              {extraIsPublic && (
                <button
                  onClick={() => copyPublicLink('ficharios', extraFicharioId)}
                  className="shrink-0 text-xs px-2 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-600 transition-colors dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
                >
                  Link
                </button>
              )}
            </>
          )}
          <button aria-expanded={showFilters} onClick={() => setShowFilters(v => !v)} className={`shrink-0 text-sm font-medium px-3 py-1 rounded-lg border transition-colors ${showFilters ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-500' : 'text-gray-600 border-gray-300 hover:bg-gray-100 dark:text-gray-300 dark:border-white/20 dark:hover:bg-white/10'}`}>
            Filtros {hasActiveFilters ? '●' : ''}
          </button>
          {showFilters && HAS_CAMERA && (
            <button aria-label="Escanear carta" onClick={() => setShowScanner(true)} className="rounded-lg px-3 py-1 bg-violet-600 text-white dark:bg-violet-500">📷</button>
          )}
        </div>

        {showFilters && (
          <div className="max-h-[49dvh] overflow-y-auto border-t border-gray-100 px-3 py-2 dark:border-white/10">
            <FilterPanel gallery searchParams={searchParams} setSearchParams={setFilterParams} collections={collections} hasActiveFilters={!!hasActiveFilters}
              onClear={() => { const next = new URLSearchParams(); next.set('cols', String(cols)); next.set('rows', String(rows)); setSearchParams(next) }}
            />
          </div>
        )}

        <div className="border-t border-gray-100 bg-white/30 px-4 py-2 flex items-center gap-3 overflow-x-auto dark:border-white/10 dark:bg-white/5">
          <span className="text-xs font-semibold text-gray-600 shrink-0 dark:text-gray-300">Formato:</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-gray-500 dark:text-gray-400">Colunas</span>
            <input type="number" min="1" max="10" value={cols} onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(v, rows) }} onWheel={e => e.currentTarget.blur()} className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
            <span className="text-gray-400 dark:text-gray-500">×</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Linhas</span>
            <input type="number" min="1" max="20" value={rows} onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setGridFormat(cols, v) }} onWheel={e => e.currentTarget.blur()} className="w-12 border border-gray-200 rounded-lg px-1 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-blue-500/40" />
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
            <div className="flex justify-center-safe">
              <Binder
                left={
                  <BinderPage>
                    <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${cardWidth}px)`, gridAutoRows: cardHeight > 0 ? `${cardHeight}px` : undefined, gap: `${GAP}px` }}>
                      {pageItems.map((pokemon, i) => (
                        <div key={pokemon.id} className="bolso-fichario rounded-lg p-0.5">
                          <PokemonCard pokemon={pokemon} card={cardMap[pokemon.id]} displayWidth={cardWidth} priority={i < 8} />
                        </div>
                      ))}
                      {Array.from({ length: perPage - pageItems.length }).map((_, i) => <EmptyPocket key={`vazio-${i}`} />)}
                    </div>
                  </BinderPage>
                }
              />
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
      {HAS_CAMERA && !showFilters && (
        <button
          aria-label="Escanear carta"
          onClick={() => setShowScanner(true)}
          className="fixed bottom-20 left-4 z-10 w-12 h-12 rounded-full bg-violet-600 text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform dark:bg-violet-500"
        >
          📷
        </button>
      )}
      {showScanner && (
        <CameraScanner
          onCardScanned={handleCardScanned}
          onClose={() => setShowScanner(false)}
          batchDestination={POKEDEX_DESTINATION}
        />
      )}
      {extraError && (
        <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-sm px-4 py-2 rounded-xl bg-red-600 text-white text-sm shadow-lg dark:bg-red-500">{extraError}</div>
      )}
      <ConfirmDialog {...visibility.dialogProps} />
    </div>
  )
}

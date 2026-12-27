import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getCardDetails, fetchCardVariants } from '../lib/tcgdex'
import { extractPokemonName, extractNumber as extractNumberFromOcr, smartSearch } from '../lib/cardOcr'
import pokemonData from '../data/pokemon.json'
import ScanQueue from './ScanQueue'
import type { QueueItem } from './ScanQueue'
import type { Worker } from 'tesseract.js'
import type { CardDetails, CardResult, CardVariant } from '../lib/tcgdex.ts'
import type { OcrNumber } from '../lib/cardOcr.ts'
import type { BatchDestination, BatchResult } from '../lib/batchSave.ts'

// Texto digitado: aceita "019/114", "19", "Pikachu", "Pikachu 019/114"
function parseManual(text: string): { number: OcrNumber | null; name: string | null } {
  const withTotal = text.match(/(\d{1,3})\s*\/\s*(\d{1,3})/)
  const standalone = text.match(/\b(\d{1,3})\b/)
  const number = withTotal
    ? { number: String(parseInt(withTotal[1], 10)), total: parseInt(withTotal[2], 10) }
    : standalone ? { number: String(parseInt(standalone[1], 10)), total: null } : null
  const name = text.replace(/\d+\s*\/?\s*\d*/g, ' ').replace(/\s+/g, ' ').trim()
  return { number, name: name.length >= 2 ? name : null }
}

// Recorta a área da carta (centro do frame), escala e converte para cinza com mais contraste
function prepareFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
  const vw = video.videoWidth
  const vh = video.videoHeight
  const cardH = Math.min(vh * 0.95, (vw * 0.95 * 88) / 63)
  const cardW = (cardH * 63) / 88
  const sx = (vw - cardW) / 2
  const sy = (vh - cardH) / 2

  const scale = Math.min(2, 1800 / cardH)
  canvas.width = Math.round(cardW * scale)
  canvas.height = Math.round(cardH * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return // navegador sem canvas 2D: o OCR lê o quadro vazio e cai no campo manual
  ctx.drawImage(video, sx, sy, cardW, cardH, 0, 0, canvas.width, canvas.height)

  // Filtro manual (ctx.filter não funciona em todos os Safari)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    const v = Math.max(0, Math.min(255, (gray - 128) * 1.6 + 128))
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
}

// batchDestination: liga o "Modo lote" (fila + "Salvar todas") e diz o destino já escolhido; onBatchSaved roda ao fechar se algo foi salvo
export default function CameraScanner({ onCardScanned, onClose, batchDestination, onBatchSaved }: {
  onCardScanned: (details: CardDetails) => void; onClose: () => void
  batchDestination?: BatchDestination | null; onBatchSaved?: () => void // roda ao fechar, se algo foi salvo
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const workerRef = useRef<Promise<Worker> | null>(null)

  const [phase, setPhase] = useState('stream') // 'stream' | 'processing' | 'results' | 'queue' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [capturedSrc, setCapturedSrc] = useState<string | null>(null)
  const [detected, setDetected] = useState<{ name: string | null; number: OcrNumber | null } | null>(null) // { name, number }
  const [manualText, setManualText] = useState('')
  const [results, setResults] = useState<CardResult[]>([])
  const [searching, setSearching] = useState(false)
  const [applying, setApplying] = useState<string | null>(null)
  const [expandedCard, setExpandedCard] = useState<CardResult | null>(null)
  const [variants, setVariants] = useState<CardVariant<CardResult>[]>([])
  const [loadingVariants, setLoadingVariants] = useState(false)
  const [batch, setBatch] = useState(false)
  const [queue, setQueue] = useState<QueueItem[]>([]) // [{ key, card, quantity }]
  const [correctingKey, setCorrectingKey] = useState<string | null>(null)
  const [lastAdded, setLastAdded] = useState<string | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [saving, setSaving] = useState(false) // "Salvar todas" em andamento: não deixa sair da fila nem fechar
  const [hasSaved, setHasSaved] = useState(false)
  const nextKey = useRef(0)
  const selection = useRef(0) // cada troca de tela invalida a carta que ainda estava sendo lida
  // Depois de salvar algo (ou com fila), o modo lote não desliga: o caminho de carta única não avisa a tela de baixo
  const batchLocked = queue.length > 0 || hasSaved

  useEffect(() => {
    if (phase !== 'stream') return
    if (!navigator.mediaDevices?.getUserMedia) {
      onClose()
      return
    }
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then(stream => {
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
      })
      .catch(err => {
        if (cancelled) return
        setErrorMsg(
          err.name === 'NotAllowedError'
            ? 'Permissão de câmera necessária. Permita o acesso nas configurações do navegador.'
            : 'Não foi possível acessar a câmera.'
        )
        setPhase('error')
      })
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }, [phase])

  // Mantém o worker do OCR entre tentativas e libera ao fechar
  useEffect(() => () => { workerRef.current?.then(w => w.terminate()).catch(() => {}) }, [])

  function getWorker() {
    workerRef.current ??= import('tesseract.js').then(({ createWorker }) => createWorker('eng'))
    return workerRef.current
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  function finish() {
    stopStream()
    if (hasSaved) onBatchSaved?.()
    onClose()
  }

  // Com cartas na fila, pede confirmação antes de descartar
  function handleClose() {
    if (saving) return
    if (queue.length) { setConfirmClose(true); return }
    finish()
  }

  function backToCamera() {
    selection.current++
    setPhase('stream')
    setCapturedSrc(null)
    setResults([])
    setDetected(null)
    setExpandedCard(null)
    setCorrectingKey(null)
    setErrorBanner(null)
  }

  function addToQueue(details: CardDetails, card: CardResult, replaceKey: string | null) {
    const scanned = { ...details, total: card.total ?? null }
    if (replaceKey) {
      setQueue(prev => prev.map(i => (i.key === replaceKey ? { ...i, card: scanned } : i)))
      backToCamera()
      setPhase('queue')
      return
    }
    setQueue(prev => [...prev, { key: `scan-${nextKey.current++}`, card: scanned, quantity: 1 }])
    setLastAdded(scanned.name ?? 'Carta')
    backToCamera()
  }

  function correctItem(item: QueueItem) {
    selection.current++
    const c = item.card
    const text = [c.name, c.localId && `${c.localId}${c.total ? `/${c.total}` : ''}`].filter(Boolean).join(' ')
    setCorrectingKey(item.key)
    setDetected(null)
    setCapturedSrc(null)
    setExpandedCard(null)
    setResults([])
    setManualText(text)
    setPhase('results')
    handleSearch(text)
  }

  // Salvas saem da fila; as que falharam ficam (com só as cópias que faltaram, se parte entrou)
  function handleSaved({ savedKeys, failed }: BatchResult) {
    const saved = new Set(savedKeys)
    const remaining = new Map(failed.flatMap(f => (f.remaining ? [[f.key, f.remaining] as const] : [])))
    if (savedKeys.length || remaining.size) setHasSaved(true)
    setQueue(prev => prev
      .filter(i => !saved.has(i.key))
      .map(i => (remaining.has(i.key) ? { ...i, quantity: remaining.get(i.key) as number } : i)))
  }

  async function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.videoWidth === 0) return

    setLastAdded(null)
    prepareFrame(video, canvas)
    setCapturedSrc(canvas.toDataURL('image/jpeg', 0.8))
    stopStream()
    setPhase('processing')

    let name: string | null = null
    let number: OcrNumber | null = null
    try {
      const worker = await getWorker()
      // 1ª leitura: carta inteira, texto livre (nome, número, tudo)
      await worker.setParameters({ tessedit_char_whitelist: '' })
      const { data } = await worker.recognize(canvas)
      name = extractPokemonName(data.text)
      number = extractNumberFromOcr(data.text)

      // 2ª leitura só de dígitos na parte de baixo, se o número não apareceu
      if (!number) {
        await worker.setParameters({ tessedit_char_whitelist: '0123456789/' })
        const top = Math.floor(canvas.height * 0.75)
        const { data: digits } = await worker.recognize(canvas, {
          rectangle: { left: 0, top, width: canvas.width, height: canvas.height - top },
        })
        number = extractNumberFromOcr(digits.text)
      }
    } catch {
      // OCR falhou: cai no campo manual
    }

    setDetected({ name, number })
    setManualText([name, number && `${number.number}${number.total ? `/${number.total}` : ''}`].filter(Boolean).join(' '))
    setResults(name || number ? await smartSearch({ name, number }) : [])
    setPhase('results')
  }

  async function handleSearch(text: string) {
    if (!text.trim()) return
    setSearching(true)
    try {
      setResults(await smartSearch(parseManual(text)))
    } catch {
      setResults([])
    } finally {
      setSearching(false)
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

  async function selectCard(card: CardResult) {
    setApplying(card.id)
    setErrorBanner(null)
    const inBatch = batch || !!correctingKey
    const replaceKey = correctingKey
    const current = selection.current
    try {
      const details = await getCardDetails(card)
      if (inBatch && current !== selection.current) return // saiu desta tela enquanto a carta era lida
      // TCGdex nem sempre retorna dexId — tenta casar pelo nome no pokemonData local
      if (!details.pokemonId) {
        // Testa nome PT e EN; aceita "Pikachu", "Pikachu V", "Pikachu VMAX", "Pikachu-ex", etc.
        const candidates = [card.name, card.englishName].filter((n): n is string => !!n).map(n => n.toLowerCase())
        const found = pokemonData.find(p => {
          const pn = p.name.toLowerCase()
          return candidates.some(n => n === pn || n.startsWith(pn + ' ') || n.startsWith(pn + '-'))
        })
        if (found) details.pokemonId = found.id
      }
      if (inBatch) { addToQueue(details, card, replaceKey); return }
      onCardScanned(details)
      stopStream()
    } catch (err) {
      if (inBatch) { setLastAdded(null); setErrorBanner(`Não foi possível ler essa carta. ${(err as Error)?.message ?? ''}`.trim()) }
      else throw err
    } finally {
      setApplying(null)
      if (!inBatch) onClose()
    }
  }

  const nothingRead = detected && !detected.name && !detected.number

  const content = (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col">
      {phase === 'error' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
          <p className="text-white text-center text-sm">{errorMsg}</p>
          {queue.length > 0 && (
            <button onClick={() => setPhase('queue')} className="px-6 py-2 bg-violet-600 text-white rounded-xl font-semibold">Ver fila ({queue.length})</button>
          )}
          <button onClick={handleClose} className="px-6 py-2 bg-white text-black rounded-xl font-semibold">Fechar</button>
        </div>
      )}

      {/* O canvas fica fora das fases para continuar existindo durante o OCR */}
      <canvas ref={canvasRef} className="hidden" />

      {phase === 'stream' && (
        <>
          <div className="relative flex-1 overflow-hidden">
            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="h-[80%] max-w-[90%] aspect-[63/88] rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
          </div>
          <div className="p-6 flex flex-col items-center gap-3 bg-black/80">
            {batch && lastAdded && <p role="status" className="text-emerald-300 text-xs text-center truncate max-w-full">✓ {lastAdded} na fila</p>}
            {errorBanner && <p role="alert" className="text-red-300 text-xs text-center">{errorBanner}</p>}
            <p className="text-white/60 text-xs text-center">Enquadre a carta inteira na moldura, com boa luz</p>
            <div className="w-full max-w-xs grid grid-cols-3 items-center">
              <div className="justify-self-start">
                {batchDestination && (
                  <label className="flex items-center gap-1.5 text-white/80 text-xs cursor-pointer select-none">
                    <input type="checkbox" checked={batch} disabled={batchLocked} onChange={e => setBatch(e.target.checked)} className="accent-violet-500" />
                    Modo lote
                  </label>
                )}
              </div>
              <button
                onClick={capture}
                aria-label="Fotografar carta"
                className="justify-self-center w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
              >
                <span className="text-2xl">📷</span>
              </button>
              <div className="justify-self-end">
                {queue.length > 0 && (
                  <button onClick={() => setPhase('queue')} className="px-3 py-1.5 rounded-full bg-violet-600 text-white text-xs font-semibold">
                    Fila ({queue.length})
                  </button>
                )}
              </div>
            </div>
            <button onClick={handleClose} className="text-white/50 text-sm mt-1">{queue.length ? 'Fechar' : 'Cancelar'}</button>
          </div>
        </>
      )}

      {phase === 'processing' && (
        <div className="flex-1 flex flex-col">
          {capturedSrc && (
            <img src={capturedSrc} alt="Frame capturado" className="w-full max-h-64 object-contain bg-black" />
          )}
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
            <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin" />
            <p className="text-white text-sm">Lendo carta…</p>
          </div>
        </div>
      )}

      {phase === 'results' && (
        <div className="flex-1 overflow-y-auto flex flex-col bg-white dark:bg-[#151829]">
          <div className="sticky top-0 bg-white/90 dark:bg-[#151829]/90 backdrop-blur px-3 pt-4 pb-3 border-b border-gray-100 dark:border-white/10">
            <div className="flex items-center gap-2">
              <input
                value={manualText}
                onChange={e => setManualText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch(manualText)}
                placeholder="Nome e/ou número da carta"
                className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40"
              />
              <button
                onClick={() => handleSearch(manualText)}
                disabled={searching}
                className="px-3 py-2 bg-violet-600 text-white rounded-lg text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 shrink-0"
              >
                {searching ? '…' : 'Buscar'}
              </button>
              <button
                onClick={handleClose}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 dark:border-white/15 dark:text-gray-300 shrink-0"
              >
                ×
              </button>
            </div>
            {correctingKey && (
              <p className="mt-1.5 text-xs text-violet-600 dark:text-violet-400">
                Corrigindo um item da fila: escolha a carta certa ·{' '}
                <button onClick={() => { backToCamera(); setPhase('queue') }} className="underline">voltar à fila</button>
              </p>
            )}
            {batch && !correctingKey && (
              <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Modo lote: a carta escolhida vai para a fila ({queue.length} na fila)</p>
            )}
            {errorBanner && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errorBanner}</p>}
            {detected && !nothingRead && (
              <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500 truncate">
                Lido: {detected.name ?? 'nome ?'} · {detected.number ? `${detected.number.number}/${detected.number.total ?? '?'}` : 'número ?'}
              </p>
            )}
          </div>

          {results.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 gap-2">
              <p className="text-gray-400 dark:text-gray-500 text-sm text-center">
                {nothingRead ? 'Não consegui ler a carta' : 'Nenhum resultado'}
              </p>
              <p className="text-gray-400 dark:text-gray-500 text-xs text-center">
                Digite o nome e/ou número (ex: Pikachu 019/114) acima
              </p>
              <button
                onClick={backToCamera}
                className="mt-3 text-sm text-violet-600 dark:text-violet-400 font-medium"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <ul className="p-3 flex flex-col gap-1">
              {results.slice(0, 50).map(card => (
                <li key={card.id} className="rounded-xl border border-gray-100 dark:border-white/10 overflow-hidden">
                  <button
                    onClick={() => expandCard(card)}
                    disabled={!!applying}
                    className="w-full flex items-center gap-3 text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors disabled:opacity-60 active:scale-[0.98]"
                  >
                    {card.image
                      ? <img src={`${card.image}/low.webp`} alt={card.name} loading="lazy" className="w-10 aspect-[63/88] object-contain rounded shrink-0" />
                      : <div className="w-10 aspect-[63/88] rounded bg-gray-100 dark:bg-white/5 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 leading-tight truncate">{card.name}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{card.setName} · {card.localId}/{card.total ?? '?'}</p>
                    </div>
                    <span className="text-gray-400 text-xs shrink-0">{expandedCard?.id === card.id ? '▲' : '▼'}</span>
                  </button>
                  {expandedCard?.id === card.id && (
                    <div className="border-t border-gray-100 dark:border-white/10 px-3 py-2">
                      {loadingVariants ? (
                        <p className="text-xs text-gray-400 dark:text-gray-500">Buscando idiomas…</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {variants.map(v => (
                            <button
                              key={v.lang}
                              onClick={() => selectCard(v.card)}
                              disabled={!!applying}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50 text-xs font-medium text-gray-700 transition-colors disabled:opacity-50 dark:border-white/15 dark:text-gray-300 dark:hover:bg-white/10"
                            >
                              <span>{v.flag}</span>
                              <span>{applying === v.card.id ? '…' : v.label}</span>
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

      {phase === 'queue' && (
        <ScanQueue
          items={queue}
          defaultDestination={batchDestination}
          onQuantity={(key, quantity) => setQueue(prev => prev.map(i => (i.key === key ? { ...i, quantity } : i)))}
          onRemove={key => setQueue(prev => prev.filter(i => i.key !== key))}
          onCorrect={correctItem}
          onSaved={handleSaved}
          onBack={backToCamera}
          saving={saving}
          onSavingChange={setSaving}
        />
      )}

      {/* Confirmação própria: o ConfirmDialog do app fica abaixo do scanner (z-50 < z-[200]) */}
      {confirmClose && (
        <div role="dialog" aria-modal="true" aria-labelledby="scan-close-title" onKeyDown={e => e.key === 'Escape' && setConfirmClose(false)} className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-6">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-[#151829]">
            <h2 id="scan-close-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Descartar a fila?</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              {queue.length === 1 ? 'Há 1 carta na fila que ainda não foi salva.' : `Há ${queue.length} cartas na fila que ainda não foram salvas.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button autoFocus onClick={() => setConfirmClose(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 dark:border-white/15 dark:text-gray-200">Continuar</button>
              <button onClick={finish} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold dark:bg-red-500">Descartar e fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return createPortal(content, document.body)
}

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { findCardsByNumber, findCardsByName, getCardDetails } from '../lib/tcgdex'

// Extracts card number from arbitrary OCR text (more flexible than parseCardNumber)
function extractCardNumber(text) {
  const withTotal = text.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/)
  if (withTotal) return { number: String(parseInt(withTotal[1], 10)), total: parseInt(withTotal[2], 10) }
  const standalone = text.match(/\b(\d{1,3})\b/)
  if (standalone) return { number: String(parseInt(standalone[1], 10)), total: null }
  return null
}

export default function CameraScanner({ onCardScanned, onClose }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  const [phase, setPhase] = useState('stream') // 'stream' | 'processing' | 'results' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [capturedSrc, setCapturedSrc] = useState(null)
  const [ocrRaw, setOcrRaw] = useState('')
  const [manualText, setManualText] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [applying, setApplying] = useState(null)

  useEffect(() => {
    if (phase !== 'stream') return
    if (!navigator.mediaDevices?.getUserMedia) {
      onClose()
      return
    }
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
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

  function stopStream() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  function handleClose() {
    stopStream()
    onClose()
  }

  async function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.videoWidth === 0) return

    const vw = video.videoWidth
    const vh = video.videoHeight
    const roiH = Math.floor(vh / 4) // bottom quarter: where the card number lives

    canvas.width = vw
    canvas.height = roiH
    const ctx = canvas.getContext('2d')
    ctx.filter = 'grayscale(100%) contrast(180%)'
    ctx.drawImage(video, 0, vh - roiH, vw, roiH, 0, 0, vw, roiH)
    ctx.filter = 'none'

    setCapturedSrc(canvas.toDataURL('image/jpeg', 0.9))
    stopStream()
    setPhase('processing')

    let rawText = ''
    try {
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng')
      await worker.setParameters({ tessedit_char_whitelist: '0123456789/' })
      const { data } = await worker.recognize(canvas)
      await worker.terminate()
      rawText = data.text.trim()
    } catch {
      rawText = ''
    }

    setOcrRaw(rawText)
    const parsed = extractCardNumber(rawText)
    setManualText(rawText)

    let found = []
    if (parsed) {
      try { found = await findCardsByNumber(parsed) } catch {}
    }
    setResults(found)
    setPhase('results')
  }

  async function handleSearch(text) {
    if (!text.trim()) return
    setSearching(true)
    try {
      const parsed = extractCardNumber(text)
      const found = parsed
        ? await findCardsByNumber(parsed)
        : text.trim().length >= 2 ? await findCardsByName(text.trim()) : []
      setResults(found)
    } catch {
      setResults([])
    } finally {
      setSearching(false)
    }
  }

  async function selectCard(card) {
    setApplying(card.id)
    try {
      const details = await getCardDetails(card)
      onCardScanned(details)
      stopStream()
    } finally {
      setApplying(null)
      onClose()
    }
  }

  const content = (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col">
      {phase === 'error' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
          <p className="text-white text-center text-sm">{errorMsg}</p>
          <button onClick={onClose} className="px-6 py-2 bg-white text-black rounded-xl font-semibold">Fechar</button>
        </div>
      )}

      {phase === 'stream' && (
        <>
          <video ref={videoRef} autoPlay playsInline muted className="flex-1 w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          <div className="p-6 flex flex-col items-center gap-3 bg-black/80">
            <p className="text-white/60 text-xs text-center">Aponte para o número da carta (parte inferior)</p>
            <button
              onClick={capture}
              className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <span className="text-2xl">📷</span>
            </button>
            <button onClick={handleClose} className="text-white/50 text-sm mt-1">Cancelar</button>
          </div>
        </>
      )}

      {phase === 'processing' && (
        <div className="flex-1 flex flex-col">
          {capturedSrc && (
            <img src={capturedSrc} alt="Frame capturado" className="w-full max-h-40 object-contain bg-black" />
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
                placeholder="Número ou nome da carta"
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
            {ocrRaw && (
              <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500 truncate">OCR: &quot;{ocrRaw}&quot;</p>
            )}
          </div>

          {results.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 gap-2">
              <p className="text-gray-400 dark:text-gray-500 text-sm text-center">
                {ocrRaw ? 'Número não identificado na imagem' : 'Nenhum resultado'}
              </p>
              <p className="text-gray-400 dark:text-gray-500 text-xs text-center">
                Digite o número (ex: 019/114) ou nome acima
              </p>
              <button
                onClick={() => { setPhase('stream'); setCapturedSrc(null); setResults([]) }}
                className="mt-3 text-sm text-violet-600 dark:text-violet-400 font-medium"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <ul className="p-3 flex flex-col gap-1">
              {results.slice(0, 50).map(card => (
                <li key={card.id}>
                  <button
                    onClick={() => selectCard(card)}
                    disabled={!!applying}
                    className="w-full flex items-center gap-3 text-left px-3 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-white/5 transition-colors disabled:opacity-60 active:scale-[0.98]"
                  >
                    {card.image
                      ? <img src={`${card.image}/low.webp`} alt={card.name} loading="lazy" className="w-10 aspect-[63/88] object-contain rounded shrink-0" />
                      : <div className="w-10 aspect-[63/88] rounded bg-gray-100 dark:bg-white/5 shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 leading-tight truncate">
                        {applying === card.id ? 'Aplicando…' : card.name}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                        {card.setName} · {card.localId}/{card.total ?? '?'}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )

  return createPortal(content, document.body)
}

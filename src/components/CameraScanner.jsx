import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { findCardsByNumber, findCardsByName, getCardDetails, fetchCardVariants } from '../lib/tcgdex'
import pokemonData from '../data/pokemon.json'

const normalize = s => String(s ?? '').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()

// Chaves de busca: nome completo sem espaços ("mrmime") e, para formas ("Giratina Altered"), só a primeira palavra
const POKEMON_KEYS = pokemonData.flatMap(p => {
  const words = p.name.split(' ')
  const keys = [{ key: normalize(p.name), query: p.name }]
  if (words.length > 1 && words[0].length >= 5) keys.push({ key: normalize(words[0]), query: words[0] })
  return keys
})

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

// Procura no texto do OCR a palavra mais parecida com um nome de Pokémon (tolerando erros de leitura)
function extractPokemonName(text) {
  // "Evolves from Ivysaur" / "Evolui de Ivysaur" citam a pré-evolução, não a carta
  const clean = text.replace(/(evolves\s+from|evolui\s+de)\s+\S+/gi, ' ')
  const words = clean.split(/[^A-Za-zÀ-ÿ]+/).map(normalize).filter(w => w.length >= 2)
  // Palavras soltas + pares ("Mr" + "Mime" → "mrmime")
  const tokens = [...words.map(w => w.length >= 3 ? w : ''), ...words.slice(1).map((w, i) => words[i] + w)]
  let best = null
  tokens.forEach((token, position) => {
    if (!token) return
    for (const { key, query } of POKEMON_KEYS) {
      const maxDist = key.length < 5 ? 0 : key.length < 7 ? 1 : 2
      const dist = key === token ? 0 : levenshtein(token, key)
      if (dist > maxDist) continue
      // Menos erros primeiro; empate → o que aparece antes (o nome fica no topo da carta) → nome mais longo
      const score = dist * 1000 + (position % words.length) - key.length / 100
      if (!best || score < best.score) best = { score, query }
    }
  })
  return best?.query ?? null
}

// Só aceita o formato "019/114" no OCR (números soltos na carta são HP, dano etc.)
function extractNumberFromOcr(text) {
  const m = text.match(/(\d{1,3})\s*\/\s*(\d{1,3})/)
  return m ? { number: String(parseInt(m[1], 10)), total: parseInt(m[2], 10) } : null
}

// Texto digitado: aceita "019/114", "19", "Pikachu", "Pikachu 019/114"
function parseManual(text) {
  const withTotal = text.match(/(\d{1,3})\s*\/\s*(\d{1,3})/)
  const standalone = text.match(/\b(\d{1,3})\b/)
  const number = withTotal
    ? { number: String(parseInt(withTotal[1], 10)), total: parseInt(withTotal[2], 10) }
    : standalone ? { number: String(parseInt(standalone[1], 10)), total: null } : null
  const name = text.replace(/\d+\s*\/?\s*\d*/g, ' ').replace(/\s+/g, ' ').trim()
  return { number, name: name.length >= 2 ? name : null }
}

const matchesName = (card, name) => {
  const n = normalize(name)
  return normalize(card.name).includes(n) || normalize(card.englishName).includes(n)
}

// Combina nome + número: busca pelo número e filtra pelo nome; se não achar, busca pelo nome e prioriza o número
async function smartSearch({ name, number }) {
  if (number) {
    let byNumber = await findCardsByNumber(number).catch(() => [])
    // Total lido errado? tenta sem o total
    if (byNumber.length === 0 && number.total != null) {
      byNumber = await findCardsByNumber({ ...number, total: null }).catch(() => [])
    }
    if (!name) return byNumber
    const both = byNumber.filter(c => matchesName(c, name))
    if (both.length > 0) return both
  }
  if (!name) return []
  const byName = await findCardsByName(name).catch(() => [])
  if (!number) return byName
  const sameNumber = c => String(parseInt(c.localId, 10)) === number.number
  const sameTotal = c => number.total != null && c.total === number.total
  return [...byName].sort((a, b) =>
    (sameNumber(b) - sameNumber(a)) || (sameTotal(b) - sameTotal(a)))
}

// Recorta a área da carta (centro do frame), escala e converte para cinza com mais contraste
function prepareFrame(video, canvas) {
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

export default function CameraScanner({ onCardScanned, onClose }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const workerRef = useRef(null)

  const [phase, setPhase] = useState('stream') // 'stream' | 'processing' | 'results' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [capturedSrc, setCapturedSrc] = useState(null)
  const [detected, setDetected] = useState(null) // { name, number }
  const [manualText, setManualText] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [applying, setApplying] = useState(null)
  const [expandedCard, setExpandedCard] = useState(null)
  const [variants, setVariants] = useState([])
  const [loadingVariants, setLoadingVariants] = useState(false)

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

  function handleClose() {
    stopStream()
    onClose()
  }

  async function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.videoWidth === 0) return

    prepareFrame(video, canvas)
    setCapturedSrc(canvas.toDataURL('image/jpeg', 0.8))
    stopStream()
    setPhase('processing')

    let name = null
    let number = null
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

  async function handleSearch(text) {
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

  async function selectCard(card) {
    setApplying(card.id)
    try {
      const details = await getCardDetails(card)
      // TCGdex nem sempre retorna dexId — tenta casar pelo nome no pokemonData local
      if (!details.pokemonId) {
        // Testa nome PT e EN; aceita "Pikachu", "Pikachu V", "Pikachu VMAX", "Pikachu-ex", etc.
        const candidates = [card.name, card.englishName].filter(Boolean).map(n => n.toLowerCase())
        const found = pokemonData.find(p => {
          const pn = p.name.toLowerCase()
          return candidates.some(n => n === pn || n.startsWith(pn + ' ') || n.startsWith(pn + '-'))
        })
        if (found) details.pokemonId = found.id
      }
      onCardScanned(details)
      stopStream()
    } finally {
      setApplying(null)
      onClose()
    }
  }

  const nothingRead = detected && !detected.name && !detected.number

  const content = (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col">
      {phase === 'error' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
          <p className="text-white text-center text-sm">{errorMsg}</p>
          <button onClick={onClose} className="px-6 py-2 bg-white text-black rounded-xl font-semibold">Fechar</button>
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
            <p className="text-white/60 text-xs text-center">Enquadre a carta inteira na moldura, com boa luz</p>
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
                onClick={() => { setPhase('stream'); setCapturedSrc(null); setResults([]); setDetected(null) }}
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
    </div>
  )

  return createPortal(content, document.body)
}

import type { Worker } from 'tesseract.js'
import { findCardsByNumber, findCardsByName } from './tcgdex.ts'
import type { CardResult } from './tcgdex.ts'
import pokemonData from '../data/pokemon.json' with { type: 'json' }

// Reconhecimento de carta por OCR: usado pela foto enviada (recognizeCard) e pela câmera
// (CameraScanner importa extractPokemonName, extractNumber e smartSearch).

export type OcrNumber = { number: string; total: number | null }
export type OcrResult = { name: string | null; number: OcrNumber | null; candidates: CardResult[] }

const normalize = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()

const POKEMON_KEYS = pokemonData.flatMap(p => {
  const words = p.name.split(' ')
  const keys = [{ key: normalize(p.name), query: p.name }]
  if (words.length > 1 && words[0].length >= 5) keys.push({ key: normalize(words[0]), query: words[0] })
  return keys
})

function levenshtein(a: string, b: string): number {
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

export function extractPokemonName(text: string): string | null {
  const clean = text.replace(/(evolves\s+from|evolui\s+de)\s+\S+/gi, ' ')
  const words = clean.split(/[^A-Za-zÀ-ÿ]+/).map(normalize).filter(w => w.length >= 2)
  const tokens = [...words.map(w => (w.length >= 3 ? w : '')), ...words.slice(1).map((w, i) => words[i] + w)]
  let bestScore = Infinity
  let bestQuery: string | null = null
  tokens.forEach((token, position) => {
    if (!token) return
    for (const { key, query } of POKEMON_KEYS) {
      const maxDist = key.length < 5 ? 0 : key.length < 7 ? 1 : 2
      const dist = key === token ? 0 : levenshtein(token, key)
      if (dist > maxDist) continue
      const score = dist * 1000 + (position % words.length) - key.length / 100
      if (score < bestScore) { bestScore = score; bestQuery = query }
    }
  })
  return bestQuery
}

// Só aceita o formato "019/114" (números soltos na carta são HP, dano etc.)
export function extractNumber(text: string): OcrNumber | null {
  const m = text.match(/(\d{1,3})\s*\/\s*(\d{1,3})/)
  return m ? { number: String(parseInt(m[1], 10)), total: parseInt(m[2], 10) } : null
}

const matchesName = (card: CardResult, name: string) => {
  const n = normalize(name)
  return normalize(card.name).includes(n) || normalize(card.englishName).includes(n)
}

// Busca pelo número e filtra pelo nome; se não achar, busca pelo nome e prioriza o número
export async function smartSearch({ name, number }: { name: string | null; number: OcrNumber | null }): Promise<CardResult[]> {
  if (number) {
    let byNumber = await findCardsByNumber(number).catch((): CardResult[] => [])
    if (byNumber.length === 0 && number.total != null) byNumber = await findCardsByNumber({ ...number, total: null }).catch((): CardResult[] => [])
    if (!name) return byNumber
    const both = byNumber.filter(c => matchesName(c, name))
    if (both.length > 0) return both
  }
  if (!name) return []
  const byName = await findCardsByName(name).catch((): CardResult[] => [])
  if (!number) return byName
  const sameNumber = (c: CardResult) => Number(String(parseInt(c.localId, 10)) === number.number)
  const sameTotal = (c: CardResult) => Number(number.total != null && c.total === number.total)
  return [...byName].sort((a, b) => (sameNumber(b) - sameNumber(a)) || (sameTotal(b) - sameTotal(a)))
}

const MAX_FILE = 15 * 1024 * 1024

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas indisponível')
  return ctx
}

// Desenha a foto em um canvas (até ~1800 px de altura), em cinza com mais contraste
async function prepareImage(file: File | null | undefined): Promise<HTMLCanvasElement> {
  if (!file?.type?.startsWith('image/') || file.size > MAX_FILE) throw new Error('arquivo inválido')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(2, 1800 / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = context2d(canvas)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    const v = Math.max(0, Math.min(255, (gray - 128) * 1.6 + 128))
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

let workerPromise: Promise<Worker> | null = null
const getWorker = (): Promise<Worker> => (workerPromise ??= import('tesseract.js')
  .then(({ createWorker }) => createWorker('eng'))
  .catch(err => { workerPromise = null; throw err })) // falhou: tenta criar de novo na próxima

// Uma leitura por vez: o worker é compartilhado e a 2ª passada troca os parâmetros dele
let queue: Promise<unknown> = Promise.resolve()

// Lê a foto e devolve { name, number, candidates } — candidates vazio = não reconheceu
export function recognizeCard(file: File): Promise<OcrResult> {
  const run = queue.then(() => readOnce(file))
  queue = run.catch(() => {})
  return run
}

async function readOnce(file: File): Promise<OcrResult> {
  const canvas = await prepareImage(file)
  const worker = await getWorker()
  const { data } = await worker.recognize(canvas)
  const name = extractPokemonName(data.text)
  let number = extractNumber(data.text)
  if (!number) {
    // Segunda tentativa só no rodapé (onde fica o "019/114"), lendo só dígitos e barra
    const footer = document.createElement('canvas')
    footer.width = canvas.width
    footer.height = Math.round(canvas.height * 0.18)
    context2d(footer).drawImage(canvas, 0, canvas.height - footer.height, canvas.width, footer.height, 0, 0, footer.width, footer.height)
    await worker.setParameters({ tessedit_char_whitelist: '0123456789/' })
    try {
      const { data: digits } = await worker.recognize(footer)
      number = extractNumber(digits.text)
    } finally {
      await worker.setParameters({ tessedit_char_whitelist: '' })
    }
  }
  if (!name && !number) return { name, number, candidates: [] }
  const candidates = await smartSearch({ name, number })
  return { name, number, candidates }
}

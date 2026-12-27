// Listas de deck no formato do Pokémon TCG Live (PTCGL): "4 Pikachu ex SVI 57", em blocos Pokémon / Trainer / Energy.
// Usado para importar um deck (DeckImportDialog) e para exportar o deck no mesmo formato.

export type DeckCategory = 'Pokemon' | 'Trainer' | 'Energy'
// average: média de cópias quando a lista traz decimais (Limitless); quantity = média arredondada (pode ser 0)
export type PtcglLine = {
  lineNo: number
  raw: string
  quantity: number
  average: number | null
  name: string
  setCode: string | null
  number: string | null
  section: DeckCategory | null
}
export type PtcglError = { lineNo: number; raw: string; reason: string }
export type PtcglGroup = { key: string; line: PtcglLine; quantity: number; average: number | null; capped: boolean }
export type ExportCard = { quantity: number; name: string; setCode?: string | null; number?: string | null; category?: string | null }

export const PTCGL_MAX_COPIES = 60 // máximo de cópias de uma carta na lista (também depois de juntar linhas repetidas)
export const PTCGL_MAX_LINES = 120 // um deck tem no máximo 60 cartas diferentes + cabeçalhos
export const PTCGL_MAX_TEXT = 50_000 // caracteres lidos do texto colado ou do arquivo
const LINE_MAX = 150 // linha maior que isso não é uma carta (e viraria uma busca enorme na TCGdex)

const SECTIONS: [RegExp, DeckCategory][] = [
  [/^pok[eé]mon\b/i, 'Pokemon'],
  [/^(trainer|treinador)\b/i, 'Trainer'],
  [/^(energy|energia)\b/i, 'Energy'],
]
// "Pokémon: 12" (PTCGL) ou "Pokémon (19.15)" (Limitless)
const HEADER = /^(pok[eé]mon|trainer|treinador|energy|energia|total\s+(cards|de\s+cartas))\s*(:|\(\s*[\d.,]+\s*\))/i
// quantidade · nome · (sigla do set · número)? — sigla em maiúsculas, com hífen nas promos (PR-SV); número aceita TG05, GG01, SV049
// quantidade inteira (4) ou média do Limitless (3.46 / 3,46)
const CARD = /^(\d+(?:[.,]\d+)?)\s+(.+?)(?:\s+([A-Z][A-Z0-9]{1,5}(?:-[A-Z0-9]{1,4})?)\s+([A-Za-z]{0,4}\d+[A-Za-z]?))?$/

const round2 = (n: number) => Math.round(n * 100) / 100

export function parsePtcglList(text: unknown): { lines: PtcglLine[]; errors: PtcglError[] } {
  const lines: PtcglLine[] = []
  const errors: PtcglError[] = []
  let section: DeckCategory | null = null
  const rows = String(text ?? '').slice(0, PTCGL_MAX_TEXT).split(/\r?\n/)
  rows.slice(0, PTCGL_MAX_LINES).forEach((rawLine, i) => {
    const lineNo = i + 1
    const raw = rawLine.trim().replace(/\s+/g, ' ')
    if (!raw) return
    if (raw.length > LINE_MAX) { errors.push({ lineNo, raw: `${raw.slice(0, 40)}…`, reason: 'Linha longa demais para ser uma carta.' }); return }
    if (HEADER.test(raw)) {
      const found = SECTIONS.find(([re]) => re.test(raw))
      if (found) section = found[1]
      return
    }
    const m = raw.match(CARD)
    if (!m) { errors.push({ lineNo, raw, reason: 'A linha precisa começar com a quantidade (ex.: 4 Pikachu ex SVI 57).' }); return }
    const isAverage = /[.,]/.test(m[1])
    const value = Number(m[1].replace(',', '.'))
    const valid = isAverage ? value > 0 && value <= PTCGL_MAX_COPIES : value >= 1 && value <= PTCGL_MAX_COPIES
    if (!valid) { errors.push({ lineNo, raw, reason: `Quantidade fora de 1 a ${PTCGL_MAX_COPIES}.` }); return }
    const quantity = isAverage ? Math.round(value) : value
    lines.push({ lineNo, raw, quantity, average: isAverage ? round2(value) : null, name: m[2], setCode: m[3] ?? null, number: m[4] ?? null, section })
  })
  if (rows.length > PTCGL_MAX_LINES) {
    errors.push({ lineNo: PTCGL_MAX_LINES + 1, raw: '', reason: `A lista passou de ${PTCGL_MAX_LINES} linhas; o resto foi ignorado.` })
  }
  return { lines, errors }
}

const stripZeros = (n: unknown) => String(n).replace(/^0+(?=\d)/, '')

// "57" do PTCGL é a mesma carta que "057" na TCGdex; "tg05" = "TG05"
export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return false
  return stripZeros(a).toLowerCase() === stripZeros(b).toLowerCase()
}

// O PTCGL escreve energia básica com símbolo ("Basic {L} Energy"); a TCGdex usa o nome ("Basic Lightning Energy")
const ENERGY_SYMBOLS: Record<string, string> = { G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', Y: 'Fairy', N: 'Dragon', C: 'Colorless' }
export function expandEnergyName(name: unknown): string {
  return String(name ?? '').replace(/\{([A-Z])\}/g, (symbol, letter: string) => ENERGY_SYMBOLS[letter] ?? symbol)
}

// Nome sem acento, maiúsculas, apóstrofo, pontuação nem o "Basic" das energias, em palavras
function nameWords(name: unknown): string[] {
  return String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^basic /, '').split(' ').filter(Boolean)
}

// "Professor's Research" = "Professor's Research (Professor Turo)"; "Mew" ≠ "Mewtwo" (compara palavras inteiras)
export function namesMatch(a: unknown, b: unknown): boolean {
  const [x, y] = [nameWords(a), nameWords(b)]
  if (!x.length || !y.length) return false
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.every((word, i) => word === long[i])
}

// A mesma carta repetida na lista vira um item só; a soma não passa de PTCGL_MAX_COPIES (capped = foi cortada).
// quantity 0 = média baixa do Limitless: entra desmarcada na revisão
export function groupPtcglLines(lines: PtcglLine[]): PtcglGroup[] {
  const groups = new Map<string, PtcglGroup>()
  for (const line of lines) {
    const key = `${line.setCode ?? ''}|${line.number ? stripZeros(line.number).toLowerCase() : ''}|${nameWords(line.name).join(' ')}`
    const prev = groups.get(key)
    // Com média (Limitless), soma as médias e arredonda no fim; sem média, soma as quantidades
    const hasAverage = line.average != null || prev?.average != null
    const average = hasAverage ? round2((prev?.average ?? prev?.quantity ?? 0) + (line.average ?? line.quantity)) : null
    const sum = average != null ? Math.round(average) : (prev?.quantity ?? 0) + line.quantity
    groups.set(key, { key, line: prev?.line ?? line, quantity: Math.min(sum, PTCGL_MAX_COPIES), average, capped: sum > PTCGL_MAX_COPIES })
  }
  return [...groups.values()]
}

const GROUPS: [DeckCategory, string][] = [['Pokemon', 'Pokémon'], ['Trainer', 'Trainer'], ['Energy', 'Energy']]
const oneLine = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim()
const SET_CODE = /^[A-Z][A-Z0-9]{1,5}(-[A-Z0-9]{1,4})?$/
const CARD_NUMBER = /^[A-Za-z]{0,4}\d+[A-Za-z]?$/

function cardLine(c: ExportCard): string {
  const parts: (string | number)[] = [c.quantity, oneLine(c.name)]
  // sigla e número vêm da TCGdex: só entram se tiverem o formato esperado (nada de quebra de linha)
  const code = oneLine(c.setCode)
  const number = oneLine(c.number)
  if (SET_CODE.test(code) && CARD_NUMBER.test(number)) parts.push(code, stripZeros(number))
  return parts.join(' ')
}

// → texto que o PTCGL aceita ao importar
export function formatPtcglList(cards: ExportCard[]): string {
  const groups = new Map<DeckCategory, ExportCard[]>(GROUPS.map(([key]) => [key, []]))
  for (const c of cards) {
    const category = groups.has(c.category as DeckCategory) ? c.category as DeckCategory : 'Pokemon'
    groups.get(category)?.push(c)
  }
  const blocks: string[] = []
  let total = 0
  for (const [key, label] of GROUPS) {
    const list = groups.get(key) ?? []
    if (!list.length) continue
    const count = list.reduce((sum, c) => sum + c.quantity, 0)
    total += count
    blocks.push([`${label}: ${count}`, ...list.map(cardLine)].join('\n'))
  }
  blocks.push(`Total Cards: ${total}`)
  return blocks.join('\n\n')
}

// Coleções (sets) da TCGdex: tamanho oficial de cada uma e quanto o usuário já tem
import type { SetProgress } from './achievements.ts'

type SetInfo = { name: string; official: number }
type CacheEntry = SetInfo & { at: number } // at = quando foi buscado (ms)
type OwnedItem = { tcgdex_ref?: string | null; tcgdex_id?: string | null }

const API = 'https://api.tcgdex.net/v2'
const CACHE_KEY = 'pokedex-sets'
const WEEK = 7 * 24 * 60 * 60 * 1000
const MAX_PARALLEL = 4
const VALID_SET = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/

// "sv06-130" → set "sv06", número "130"; "swsh12.5-153" → "swsh12.5"
export function splitTcgdexId(id: unknown): { setId: string; localId: string } | null {
  const i = typeof id === 'string' ? id.lastIndexOf('-') : -1
  if (typeof id !== 'string' || i <= 0) return null
  const setId = id.slice(0, i)
  return VALID_SET.test(setId) && !setId.includes('..') ? { setId, localId: id.slice(i + 1) } : null
}

// Só aceita entradas no formato esperado (o localStorage pode ter sido alterado ou corrompido)
const validEntry = (e: unknown): e is CacheEntry => {
  const x = e as CacheEntry | null
  return !!x && typeof x === 'object' && typeof x.name === 'string'
    && Number.isInteger(x.official) && x.official >= 0 && Number.isFinite(x.at) && x.at <= Date.now()
}
function readCache(): Map<string, CacheEntry> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return new Map()
    return new Map(Object.entries(raw).filter((pair): pair is [string, CacheEntry] => VALID_SET.test(pair[0]) && validEntry(pair[1])))
  } catch { return new Map() }
}
function saveEntries(entries: [string, CacheEntry][]): void {
  // Lê de novo antes de gravar: outra busca pode ter salvo coleções nesse meio-tempo
  const cache = readCache()
  for (const [id, e] of entries) cache.set(id, e)
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(cache))) } catch { /* sem localStorage */ }
}

async function fetchSet(setId: string): Promise<SetInfo | null> {
  for (const lang of ['pt', 'en']) {
    const r = await fetch(`${API}/${lang}/sets/${encodeURIComponent(setId)}`)
    if (r.status === 404) continue
    if (!r.ok) throw new Error('TCGdex indisponível')
    const d = await r.json() as { name?: string; cardCount?: { official?: number } } | null
    const official = Number(d?.cardCount?.official)
    if (Number.isInteger(official) && official > 0) return { name: String(d?.name ?? setId).slice(0, 80), official }
  }
  return null // set que a TCGdex não conhece
}

const inFlight = new Map<string, Promise<CacheEntry>>() // evita buscar a mesma coleção duas vezes ao mesmo tempo
function loadSet(setId: string): Promise<CacheEntry> {
  let pending = inFlight.get(setId)
  if (!pending) {
    pending = fetchSet(setId)
      .then(info => ({ ...(info ?? { name: setId, official: 0 }), at: Date.now() }))
      .finally(() => inFlight.delete(setId))
    inFlight.set(setId, pending)
  }
  return pending
}

// { info: Map(setId → { name, official }), failed } com cache de 7 dias no navegador
export async function getSetInfo(setIds: string[]): Promise<{ info: Map<string, CacheEntry>; failed: number }> {
  const cache = readCache()
  const now = Date.now()
  const missing = setIds.filter(id => { const e = cache.get(id); return !(e && now - e.at < WEEK) })
  const fresh: [string, CacheEntry][] = []
  let failed = 0
  const queue = [...missing]
  async function worker() {
    while (queue.length) {
      const id = queue.shift() as string
      try { fresh.push([id, await loadSet(id)]) } catch { failed++ } // sem rede: tenta de novo na próxima visita
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, missing.length) }, worker))
  if (fresh.length) saveEntries(fresh)
  for (const [id, e] of fresh) cache.set(id, e)
  const info = new Map(setIds.flatMap(id => { const e = cache.get(id); return e && e.official > 0 ? [[id, e] as const] : [] }))
  return { info, failed }
}

// Progresso por coleção: cartas diferentes com número dentro do oficial (secretas acima do oficial não contam).
// Devolve { list, failed } — failed = coleções que não deu para consultar agora
export async function setProgress(items: OwnedItem[]): Promise<{ list: SetProgress[]; failed: number }> {
  const bySet = new Map<string, Set<number>>()
  for (const item of items) {
    const parts = splitTcgdexId(item.tcgdex_ref ?? item.tcgdex_id)
    if (!parts) continue
    const n = parseInt(parts.localId, 10)
    if (!Number.isFinite(n)) continue
    let numbers = bySet.get(parts.setId)
    if (!numbers) { numbers = new Set(); bySet.set(parts.setId, numbers) }
    numbers.add(n)
  }
  if (!bySet.size) return { list: [], failed: 0 }
  const { info, failed } = await getSetInfo([...bySet.keys()])
  const list = [...bySet].flatMap(([id, numbers]) => {
    const set = info.get(id)
    if (!set) return []
    const owned = [...numbers].filter(n => n >= 1 && n <= set.official).length
    return [{ id, name: set.name, owned, total: set.official, done: owned >= set.official }]
  }).sort((a, b) => b.owned / b.total - a.owned / a.total)
  return { list, failed }
}

// ── Modo coleção por set (/sets) ─────────────────────────────────────────────

// Número da carta sem zeros à esquerda ("007" → "7"; "TG05" → "tg05")
const normalLocal = (localId: unknown) => String(localId ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase()

// Secreta = fora da numeração oficial (ex.: 166–207 no 151 de 165). Set de promos (oficial = total) não tem secretas
export function isSecretCard(localId: string, official: number, total: number): boolean {
  if (!official || official >= total) return false
  const n = /^\d+$/.test(String(localId).trim()) ? parseInt(localId, 10) : NaN
  return !(n >= 1 && n <= official)
}

// Cartas diferentes que o usuário tem, por set: Map(setId → Set(número normalizado))
export function ownedBySet(items: OwnedItem[]): Map<string, Set<string>> {
  const bySet = new Map<string, Set<string>>()
  for (const item of items) {
    const parts = splitTcgdexId(item.tcgdex_ref ?? item.tcgdex_id)
    if (!parts) continue
    let owned = bySet.get(parts.setId)
    if (!owned) { owned = new Set(); bySet.set(parts.setId, owned) }
    owned.add(normalLocal(parts.localId))
  }
  return bySet
}

export const ownsCard = (owned: Set<string> | null | undefined, localId: string): boolean => !!owned?.has(normalLocal(localId))

// Tamanho das duas barras. Set sem número oficial (0) ou de promos: uma barra só, com todas as cartas
export function setTotals(official: number, total: number): { mainTotal: number; secretTotal: number } {
  if (!official || official >= total) return { mainTotal: Math.max(official, total), secretTotal: 0 }
  return { mainTotal: official, secretTotal: total - official }
}

// Progresso das duas barras de um set a partir dos números que o usuário tem (limitado ao tamanho de cada barra).
// Na lista de sets não dá para conferir se cada número existe no set; a página do set conta só cartas existentes
export function setCompletion(owned: Iterable<string> | null | undefined, official: number, total: number) {
  const { mainTotal, secretTotal } = setTotals(official, total)
  let main = 0
  let secret = 0
  for (const local of owned ?? []) {
    if (isSecretCard(local, official, total)) secret++
    else main++
  }
  return { main: Math.min(main, mainTotal), mainTotal, secret: Math.min(secret, secretTotal), secretTotal }
}

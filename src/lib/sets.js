// Coleções (sets) da TCGdex: tamanho oficial de cada uma e quanto o usuário já tem
const API = 'https://api.tcgdex.net/v2'
const CACHE_KEY = 'pokedex-sets'
const WEEK = 7 * 24 * 60 * 60 * 1000
const MAX_PARALLEL = 4
const VALID_SET = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/

// "sv06-130" → set "sv06", número "130"; "swsh12.5-153" → "swsh12.5"
export function splitTcgdexId(id) {
  const i = typeof id === 'string' ? id.lastIndexOf('-') : -1
  if (i <= 0) return null
  const setId = id.slice(0, i)
  return VALID_SET.test(setId) && !setId.includes('..') ? { setId, localId: id.slice(i + 1) } : null
}

// Só aceita entradas no formato esperado (o localStorage pode ter sido alterado ou corrompido)
const validEntry = e => !!e && typeof e === 'object' && typeof e.name === 'string'
  && Number.isInteger(e.official) && e.official >= 0 && Number.isFinite(e.at) && e.at <= Date.now()
function readCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return new Map()
    return new Map(Object.entries(raw).filter(([id, e]) => VALID_SET.test(id) && validEntry(e)))
  } catch { return new Map() }
}
function saveEntries(entries) {
  // Lê de novo antes de gravar: outra busca pode ter salvo coleções nesse meio-tempo
  const cache = readCache()
  for (const [id, e] of entries) cache.set(id, e)
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(cache))) } catch { /* sem localStorage */ }
}

async function fetchSet(setId) {
  for (const lang of ['pt', 'en']) {
    const r = await fetch(`${API}/${lang}/sets/${encodeURIComponent(setId)}`)
    if (r.status === 404) continue
    if (!r.ok) throw new Error('TCGdex indisponível')
    const d = await r.json()
    const official = Number(d?.cardCount?.official)
    if (Number.isInteger(official) && official > 0) return { name: String(d.name ?? setId).slice(0, 80), official }
  }
  return null // set que a TCGdex não conhece
}

const inFlight = new Map() // setId → promessa (evita buscar a mesma coleção duas vezes ao mesmo tempo)
function loadSet(setId) {
  if (!inFlight.has(setId)) {
    inFlight.set(setId, fetchSet(setId)
      .then(info => ({ ...(info ?? { name: setId, official: 0 }), at: Date.now() }))
      .finally(() => inFlight.delete(setId)))
  }
  return inFlight.get(setId)
}

// { info: Map(setId → { name, official }), failed } com cache de 7 dias no navegador
export async function getSetInfo(setIds) {
  const cache = readCache()
  const now = Date.now()
  const missing = setIds.filter(id => !(cache.has(id) && now - cache.get(id).at < WEEK))
  const fresh = []
  let failed = 0
  const queue = [...missing]
  async function worker() {
    while (queue.length) {
      const id = queue.shift()
      try { fresh.push([id, await loadSet(id)]) } catch { failed++ } // sem rede: tenta de novo na próxima visita
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, missing.length) }, worker))
  if (fresh.length) saveEntries(fresh)
  for (const [id, e] of fresh) cache.set(id, e)
  const info = new Map(setIds.filter(id => cache.get(id)?.official > 0).map(id => [id, cache.get(id)]))
  return { info, failed }
}

// Progresso por coleção: cartas diferentes com número dentro do oficial (secretas acima do oficial não contam).
// Devolve { list, failed } — failed = coleções que não deu para consultar agora
export async function setProgress(items) {
  const bySet = new Map()
  for (const item of items) {
    const parts = splitTcgdexId(item.tcgdex_ref ?? item.tcgdex_id)
    if (!parts) continue
    const n = parseInt(parts.localId, 10)
    if (!Number.isFinite(n)) continue
    if (!bySet.has(parts.setId)) bySet.set(parts.setId, new Set())
    bySet.get(parts.setId).add(n)
  }
  if (!bySet.size) return { list: [], failed: 0 }
  const { info, failed } = await getSetInfo([...bySet.keys()])
  const list = [...bySet].filter(([id]) => info.has(id)).map(([id, numbers]) => {
    const { name, official } = info.get(id)
    const owned = [...numbers].filter(n => n >= 1 && n <= official).length
    return { id, name, owned, total: official, done: owned >= official }
  }).sort((a, b) => b.owned / b.total - a.owned / a.total)
  return { list, failed }
}

// ── Modo coleção por set (/sets) ─────────────────────────────────────────────

// Número da carta sem zeros à esquerda ("007" → "7"; "TG05" → "tg05")
const normalLocal = localId => String(localId ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase()

// Secreta = fora da numeração oficial (ex.: 166–207 no 151 de 165). Set de promos (oficial = total) não tem secretas
export function isSecretCard(localId, official, total) {
  if (!official || official >= total) return false
  const n = /^\d+$/.test(String(localId).trim()) ? parseInt(localId, 10) : NaN
  return !(n >= 1 && n <= official)
}

// Cartas diferentes que o usuário tem, por set: Map(setId → Set(número normalizado))
export function ownedBySet(items) {
  const bySet = new Map()
  for (const item of items) {
    const parts = splitTcgdexId(item.tcgdex_ref ?? item.tcgdex_id)
    if (!parts) continue
    if (!bySet.has(parts.setId)) bySet.set(parts.setId, new Set())
    bySet.get(parts.setId).add(normalLocal(parts.localId))
  }
  return bySet
}

export const ownsCard = (owned, localId) => !!owned?.has(normalLocal(localId))

// Tamanho das duas barras. Set sem número oficial (0) ou de promos: uma barra só, com todas as cartas
export function setTotals(official, total) {
  if (!official || official >= total) return { mainTotal: Math.max(official, total), secretTotal: 0 }
  return { mainTotal: official, secretTotal: total - official }
}

// Progresso das duas barras de um set a partir dos números que o usuário tem (limitado ao tamanho de cada barra).
// Na lista de sets não dá para conferir se cada número existe no set; a página do set conta só cartas existentes
export function setCompletion(owned, official, total) {
  const { mainTotal, secretTotal } = setTotals(official, total)
  let main = 0
  let secret = 0
  for (const local of owned ?? []) {
    if (isSecretCard(local, official, total)) secret++
    else main++
  }
  return { main: Math.min(main, mainTotal), mainTotal, secret: Math.min(secret, secretTotal), secretTotal }
}

// CardZ Marketcap (https://cardzmarketcap.com): preço de referência PSA 10 e população, para cartas graduadas.
// Grátis, sem chave e com CORS; a fonte pede citação ("CardZ Marketcap, dados de <data>").
// Só mostra quando a carta casa sem dúvida (nome + número + total + idioma, e o set desempata); senão, nada.

const API = 'https://cardzmarketcap.com/api/v1'
export const CARDZ_URL = 'https://cardzmarketcap.com'

const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
// "025" → "25", "TG05" → "tg5" (zeros à esquerda só na parte numérica)
const normNumber = n => String(n ?? '').trim().toLowerCase().replace(/^([a-z]*)0*(\d)/, '$1$2')
// "215/203" → { prefix: null, number: '215', total: '203' }; "SVP-025/165" → { prefix: 'svp', ... }
function parseNumber(collectorNumber) {
  const m = String(collectorNumber ?? '').trim().match(/^(?:([A-Za-z0-9]+)-)?([A-Za-z]*\d+)\s*\/\s*([A-Za-z]*\d+)$/)
  return m ? { prefix: m[1]?.toLowerCase() ?? null, number: normNumber(m[2]), total: normNumber(m[3]) } : null
}
// Japonês e coreano têm catálogo próprio; PT e EN usam a numeração da edição em inglês; "Outro" não busca
const CARDZ_LANGUAGE = { JA: 'ja', KO: 'ko', EN: 'en', PT_BR: 'en' }
const sameSet = (a, b) => { const x = fold(a); const y = fold(b); return !!x && !!y && (x.includes(y) || y.includes(x)) }

// hits: resultado de /search; target: { name, number, total, language, setName } → hit ou null.
// Prefere nada a uma carta errada: idioma, número, total (ou o set, se faltar o total) e set conhecido precisam bater.
export function matchCardzHit(hits, { name, number, total, language, setName }) {
  const lang = CARDZ_LANGUAGE[language]
  if (!lang || !name || !number) return null
  if (total == null && !setName) return null
  const wantedName = fold(name)
  const wantedNumber = normNumber(number)
  const wantedTotal = total != null ? normNumber(total) : null
  const candidates = (hits ?? []).filter(h => {
    if (h?.kind !== 'card' || h.cardLanguage !== lang) return false
    const n = parseNumber(h.collectorNumber)
    if (!n || n.prefix || n.number !== wantedNumber || (wantedTotal && n.total !== wantedTotal)) return false
    if (setName && !sameSet(h.setName?.en, setName)) return false
    return ` ${fold(h.officialName ?? h.name?.en)} `.includes(` ${wantedName} `)
  })
  return candidates.length === 1 ? candidates[0] : null
}

const TIMEOUT_MS = 10000

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`CardZ respondeu ${res.status}`)
  return res.json()
}

const ready = v => (v?.status === 'ready' && Number.isFinite(v.value) ? v : null)
const references = new Map()

// target: { name (em inglês), number, total, language, setName }
// → { id, url, psa10Usd, psa10AsOf, populationPsa10, ungradedUsd, sparkline, asOf } | null (sem referência)
export function findPsa10Reference(target) {
  if (!target?.name || !target?.number) return Promise.resolve(null)
  const key = JSON.stringify(target)
  if (!references.has(key)) {
    const load = (async () => {
      const query = `${target.name} ${target.number}${target.total ? `/${target.total}` : ''}`
      const search = await getJson(`${API}/search?q=${encodeURIComponent(query)}`)
      const hit = matchCardzHit(search?.hits, target)
      if (!hit || !/^[a-z0-9]{6,40}$/i.test(hit.id)) return null
      const card = await getJson(`${API}/cards/${encodeURIComponent(hit.id)}`)
      // Nome exato no detalhe (a busca só traz o nome longo): "Charizard" não pode virar "Charizard ex"
      if (fold(card?.name?.en) !== fold(target.name)) return null
      const psa10 = ready(card?.pricePsa10)
      if (!psa10) return null
      return {
        id: hit.id,
        url: `${CARDZ_URL}/card/${encodeURIComponent(hit.id)}`,
        psa10Usd: psa10.value,
        psa10AsOf: psa10.asOf ?? null,
        populationPsa10: ready(card.populationPsa10)?.value ?? null,
        ungradedUsd: ready(card.priceUngradedReference)?.value ?? null,
        sparkline: Array.isArray(card.salesSparkline) ? card.salesSparkline.filter(Number.isFinite) : [],
        asOf: search?.effectiveAt ?? null,
      }
    })()
    references.set(key, load.catch(err => { references.delete(key); throw err }))
  }
  return references.get(key)
}

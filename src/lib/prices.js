import { supabase } from './supabase'

const TCGDEX = 'https://api.tcgdex.net/v2/en/cards/'
const RATES_KEY = 'pokedex-cambio'
const DAY = 24 * 60 * 60 * 1000
const MAX_PARALLEL = 6
const MAX_IDS = 3000 // ids aceitos por chamada
const MAX_FETCH = 150 // buscas na TCGdex por chamada; o resto fica para a próxima visita (já com cache)
const CHUNK = 100 // ids por consulta/gravação no Supabase (evita URL gigante)
const MAX_PRICE = 100000 // € / US$ / R$ acima disso é tratado como inválido
const VALID_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/ // ex.: "sv06-130", "swsh12.5-153"
const isValidId = id => typeof id === 'string' && VALID_ID.test(id) && !id.includes('..')
const validPrice = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PRICE ? v : null)
// Cotação plausível de € ou US$ em R$
const validRates = r => !!r && [r.eur, r.usd].every(v => Number.isFinite(v) && v > 1 && v < 20)

// ── Câmbio (€ e US$ → R$), cotação diária do Banco Central Europeu, guardada 24 h no navegador
let ratesPromise = null
export function getRates() {
  ratesPromise ??= loadRates().then(r => {
    // Falhou: tenta de novo na próxima chamada; deu certo: guarda por 24 h
    if (!r) ratesPromise = null
    else setTimeout(() => { ratesPromise = null }, DAY)
    return r
  })
  return ratesPromise
}
async function loadRates() {
  let saved = null
  try { saved = JSON.parse(localStorage.getItem(RATES_KEY) || 'null') } catch { /* sem localStorage */ }
  if (!validRates(saved) || !(saved.at <= Date.now())) saved = null
  if (saved && Date.now() - saved.at < DAY) return saved
  try {
    const [eur, usd] = await Promise.all(['EUR', 'USD'].map(async from => {
      const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=BRL`)
      if (!r.ok) throw new Error('câmbio indisponível')
      return (await r.json())?.rates?.BRL
    }))
    const fresh = { eur, usd, at: Date.now() }
    if (!validRates(fresh)) throw new Error('cotação fora do esperado')
    try { localStorage.setItem(RATES_KEY, JSON.stringify(fresh)) } catch { /* ignora */ }
    return fresh
  } catch {
    return saved // última cotação conhecida (ou null: valores ficam sem conversão)
  }
}

// ── Preço de mercado por carta da TCGdex, com cache de 24 h na tabela card_prices
function pricingFrom(card) {
  const cm = card?.pricing?.cardmarket
  const tp = card?.pricing?.tcgplayer
  const tpMarket = tp && Object.values(tp).find(v => v && typeof v === 'object' && v.marketPrice)?.marketPrice
  return { eur_trend: validPrice(cm?.trend) ?? validPrice(cm?.avg), usd_market: validPrice(tpMarket) }
}

// updated_at vai junto (sem o trigger de docs/sql/harden_card_prices.sql o upsert não o atualizaria; com ele o banco usa a hora dele)
async function fetchFromTcgdex(ids) {
  const rows = []
  const queue = [...ids]
  async function worker() {
    while (queue.length) {
      const id = queue.shift()
      try {
        const r = await fetch(TCGDEX + encodeURIComponent(id))
        // 404 = carta sem preço na TCGdex: grava vazio para não buscar de novo por 24 h
        if (r.status === 404) { rows.push({ tcgdex_id: id, eur_trend: null, usd_market: null, updated_at: new Date().toISOString() }); continue }
        if (!r.ok) continue
        rows.push({ tcgdex_id: id, ...pricingFrom(await r.json()), updated_at: new Date().toISOString() })
      } catch { /* sem rede: fica sem preço desta vez */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, ids.length) }, worker))
  return rows
}

// Devolve Map(tcgdex_id → { eur_trend, usd_market }). Busca na TCGdex só o que faltar ou tiver mais de 24 h.
export async function getCardPrices(tcgdexIds) {
  const ids = [...new Set(tcgdexIds.filter(isValidId))].slice(0, MAX_IDS)
  const map = new Map()
  if (!ids.length) return map
  const chunks = []
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK))
  const results = await Promise.all(chunks.map(c =>
    supabase.from('card_prices').select('tcgdex_id, eur_trend, usd_market, updated_at').in('tcgdex_id', c)))
  for (const { data, error } of results) {
    if (error) throw new Error(`Não foi possível ler os preços. ${error.message}`)
    for (const row of data) map.set(row.tcgdex_id, row)
  }
  const stale = ids.filter(id => {
    const row = map.get(id)
    // Data no futuro (inválida) também conta como velha
    const age = row ? Date.now() - new Date(row.updated_at).getTime() : Infinity
    return !(age >= 0 && age <= DAY)
  })
  if (stale.length) {
    const fresh = await fetchFromTcgdex(stale.slice(0, MAX_FETCH))
    for (const row of fresh) map.set(row.tcgdex_id, row)
    // Cache compartilhado: só quem está logado grava (as regras do banco barram visitantes)
    if (fresh.length) {
      for (let i = 0; i < fresh.length; i += CHUNK) {
        const { error } = await supabase.from('card_prices').upsert(fresh.slice(i, i + CHUNK))
        if (error) { if (import.meta.env.DEV) console.warn('Cache de preços não gravado:', error.message); break }
      }
    }
  }
  return map
}

// ── Valores
// Preço de mercado em R$ (null se não houver preço ou câmbio)
export function marketBrl(priceRow, rates) {
  if (!priceRow || !rates) return null
  const eur = validPrice(Number(priceRow.eur_trend))
  if (eur) return eur * rates.eur
  const usd = validPrice(Number(priceRow.usd_market))
  if (usd) return usd * rates.usd
  return null
}

// Valor unitário de uma carta: o manual tem prioridade; senão o de mercado
export function unitValue(item, priceMap, rates) {
  if (item.manual_value_brl != null && item.manual_value_brl !== '') {
    const v = Number(item.manual_value_brl)
    if (Number.isFinite(v) && v >= 0 && v <= MAX_PRICE) return v
  }
  return marketBrl(priceMap.get(item.tcgdex_id), rates)
}

// Quantidade válida (1–99); qualquer outra coisa conta como 1
export const safeQuantity = q => (Number.isInteger(q) && q > 0 && q < 100 ? q : 1)

// Soma (valor unitário × quantidade) e quantas cartas ficaram sem preço
export function totalValue(items, priceMap, rates) {
  let total = 0
  let semPreco = 0
  for (const item of items) {
    const v = unitValue(item, priceMap, rates)
    const q = safeQuantity(item.quantity)
    if (v == null) semPreco += q
    else total += v * q
  }
  return { total, semPreco }
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatBRL = v => (v == null ? '—' : brl.format(v))

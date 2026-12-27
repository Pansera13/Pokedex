import { supabase } from './supabase.ts'

export type Rates = { eur: number; usd: number; at: number } // at = quando foi buscada (ms)
export type PriceRow = { tcgdex_id: string; eur_trend: number | null; usd_market: number | null; updated_at: string }
export type PriceMap = Map<string, PriceRow>
// Item com valor: carta da Pokédex ou espaço de fichário
export type Valued = { manual_value_brl?: number | string | null; tcgdex_id?: string | null; quantity?: unknown }

const RATES_KEY = 'pokedex-cambio'
const DAY = 24 * 60 * 60 * 1000
const MAX_IDS = 3000 // ids aceitos por chamada
const MAX_FETCH = 150 // ids enviados ao servidor por chamada (limite da Edge Function); o resto fica para a próxima visita
const CHUNK = 100 // ids por consulta/gravação no Supabase (evita URL gigante)
const MAX_PRICE = 100000 // € / US$ / R$ acima disso é tratado como inválido
const VALID_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/ // ex.: "sv06-130", "swsh12.5-153"
const isValidId = (id: unknown): id is string => typeof id === 'string' && VALID_ID.test(id) && !id.includes('..')
const validPrice = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PRICE ? v : null)
// Cotação plausível de € ou US$ em R$
const validRates = (r: unknown): r is Rates => {
  const x = r as Rates | null
  return !!x && [x.eur, x.usd].every(v => Number.isFinite(v) && v > 1 && v < 20)
}

// ── Câmbio (€ e US$ → R$), cotação diária do Banco Central Europeu, guardada 24 h no navegador
let ratesPromise: Promise<Rates | null> | null = null
export function getRates(): Promise<Rates | null> {
  ratesPromise ??= loadRates().then(r => {
    // Falhou: tenta de novo na próxima chamada; deu certo: guarda por 24 h
    if (!r) ratesPromise = null
    else setTimeout(() => { ratesPromise = null }, DAY)
    return r
  })
  return ratesPromise
}
async function loadRates(): Promise<Rates | null> {
  let saved: Rates | null = null
  try { saved = JSON.parse(localStorage.getItem(RATES_KEY) || 'null') } catch { /* sem localStorage */ }
  if (!validRates(saved) || !(saved.at <= Date.now())) saved = null
  if (saved && Date.now() - saved.at < DAY) return saved
  try {
    const [eur, usd] = await Promise.all(['EUR', 'USD'].map(async from => {
      const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=BRL`)
      if (!r.ok) throw new Error('câmbio indisponível')
      return ((await r.json()) as { rates?: { BRL?: number } } | null)?.rates?.BRL
    }))
    const fresh = { eur, usd, at: Date.now() }
    if (!validRates(fresh)) throw new Error('cotação fora do esperado')
    try { localStorage.setItem(RATES_KEY, JSON.stringify(fresh)) } catch { /* ignora */ }
    return fresh
  } catch {
    return saved // última cotação conhecida (ou null: valores ficam sem conversão)
  }
}

// ── Preço de mercado por carta da TCGdex, com cache de 24 h na tabela card_prices.
// Quem busca na TCGdex e grava no cache é a Edge Function card-prices (supabase/functions/card-prices),
// no servidor: o navegador só lê a tabela e pede a atualização dos ids velhos.
async function refreshOnServer(ids: string[]): Promise<PriceRow[]> {
  const { data, error } = await supabase.functions.invoke<{ rows?: PriceRow[] }>('card-prices', { body: { ids } })
  if (error) {
    if (import.meta.env.DEV) console.warn('Preços não atualizados:', error.message)
    return [] // fica com o que já estava no cache
  }
  return Array.isArray(data?.rows) ? data.rows : []
}

// Carta sem tcgdex_id salvo, mas com imagem oficial da TCGdex: ".../sv/sv03.5/166/high.webp" → "sv03.5-166"
const TCGDEX_IMAGE = /^https:\/\/assets\.tcgdex\.net\/[a-z-]+\/[^/]+\/([A-Za-z0-9._-]+)\/([A-Za-z0-9]+)(?:\/|$)/
export const tcgdexRefOf = (item: { tcgdex_id?: string | null; image_url?: string | null } | null | undefined): string | null =>
  item?.tcgdex_id || (item?.image_url?.match(TCGDEX_IMAGE)?.slice(1, 3).join('-') ?? null)

// Devolve Map(tcgdex_id → { eur_trend, usd_market }). Pede ao servidor só o que faltar ou tiver mais de 24 h.
export async function getCardPrices(tcgdexIds: (string | null | undefined)[]): Promise<PriceMap> {
  const ids = [...new Set(tcgdexIds.filter(isValidId))].slice(0, MAX_IDS)
  const map: PriceMap = new Map()
  if (!ids.length) return map
  const chunks: string[][] = []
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
    for (const row of await refreshOnServer(stale.slice(0, MAX_FETCH))) map.set(row.tcgdex_id, row)
  }
  return map
}

// ── Valores
// Preço de mercado em R$ (null se não houver preço ou câmbio)
export function marketBrl(priceRow: PriceRow | null | undefined, rates: Rates | null | undefined): number | null {
  if (!priceRow || !rates) return null
  const eur = validPrice(Number(priceRow.eur_trend))
  if (eur) return eur * rates.eur
  const usd = validPrice(Number(priceRow.usd_market))
  if (usd) return usd * rates.usd
  return null
}

// Valor unitário de uma carta: o manual tem prioridade; senão o de mercado
export function unitValue(item: Valued, priceMap: PriceMap, rates: Rates | null | undefined): number | null {
  if (item.manual_value_brl != null && item.manual_value_brl !== '') {
    const v = Number(item.manual_value_brl)
    if (Number.isFinite(v) && v >= 0 && v <= MAX_PRICE) return v
  }
  return marketBrl(item.tcgdex_id ? priceMap.get(item.tcgdex_id) : undefined, rates)
}

// Quantidade válida (1–99); qualquer outra coisa conta como 1
export const safeQuantity = (q: unknown): number => (Number.isInteger(q) && (q as number) > 0 && (q as number) < 100 ? q as number : 1)

// Soma (valor unitário × quantidade) e quantas cartas ficaram sem preço
export function totalValue(items: Valued[], priceMap: PriceMap, rates: Rates | null | undefined): { total: number; semPreco: number } {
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
export const formatBRL = (v: number | null | undefined): string => (v == null ? '—' : brl.format(v))

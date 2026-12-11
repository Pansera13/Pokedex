// Edge Function card-prices: busca o preço das cartas na TCGdex NO SERVIDOR e grava no cache card_prices.
// O navegador só manda a lista de ids; nenhum usuário consegue gravar preço por conta própria.
// Chamada por src/lib/prices.js (getCardPrices) com supabase.functions.invoke('card-prices', { body: { ids } }).
import { createClient } from 'npm:@supabase/supabase-js@2'

const TCGDEX = 'https://api.tcgdex.net/v2/en/cards/'
const VALID_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/
const MAX_IDS = 150 // por chamada
const PARALLEL = 8
const MAX_PRICE = 100000
const FRESH_MS = 23 * 60 * 60 * 1000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const validPrice = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PRICE ? v : null)

// deno-lint-ignore no-explicit-any
function pricingFrom(card: any) {
  const cm = card?.pricing?.cardmarket
  const tp = card?.pricing?.tcgplayer
  // deno-lint-ignore no-explicit-any
  const tpMarket = tp && Object.values(tp).find((v: any) => v && typeof v === 'object' && v.marketPrice) as any
  return { eur_trend: validPrice(cm?.trend) ?? validPrice(cm?.avg), usd_market: validPrice(tpMarket?.marketPrice) }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const body = await req.json().catch(() => null)
  const raw = Array.isArray(body?.ids) ? body.ids : []
  const ids = [...new Set(raw.filter((id: unknown) => typeof id === 'string' && VALID_ID.test(id) && !id.includes('..')))]
    .slice(0, MAX_IDS) as string[]
  if (!ids.length) return json({ rows: [] })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  // Não busca de novo o que foi atualizado nas últimas ~23 h
  const { data: existing, error: readErr } = await db.from('card_prices').select('tcgdex_id, updated_at').in('tcgdex_id', ids)
  if (readErr) return json({ error: readErr.message }, 500)
  const fresh = new Set((existing ?? []).filter(r => Date.now() - new Date(r.updated_at).getTime() < FRESH_MS).map(r => r.tcgdex_id))
  const queue = ids.filter(id => !fresh.has(id))

  const rows: { tcgdex_id: string; eur_trend: number | null; usd_market: number | null }[] = []
  async function worker() {
    while (queue.length) {
      const id = queue.shift()!
      try {
        const r = await fetch(TCGDEX + encodeURIComponent(id))
        if (r.status === 404) { rows.push({ tcgdex_id: id, eur_trend: null, usd_market: null }); continue }
        if (!r.ok) continue
        rows.push({ tcgdex_id: id, ...pricingFrom(await r.json()) })
      } catch { /* TCGdex fora do ar: fica para a próxima */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker))

  if (rows.length) {
    const { error } = await db.from('card_prices').upsert(rows) // updated_at vem do trigger card_prices_guard
    if (error) return json({ error: error.message }, 500)
  }

  const { data, error } = await db.from('card_prices').select('tcgdex_id, eur_trend, usd_market, updated_at').in('tcgdex_id', ids)
  if (error) return json({ error: error.message }, 500)
  return json({ rows: data })
})

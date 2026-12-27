import { supabase } from './supabase.ts'
import { EXCESSO, slotsOf, asJson } from './ficharios.ts'
import { tcgdexRefOf, safeQuantity } from './prices.ts'
import { pokemonNameById, pokemonIdFromName, pokemonIdsMatching } from './pokemonNames.ts'
import type { Slot } from '../types/binder.ts'
import type { Json, Tables } from '../types/database.ts'

// Trocas entre usuários (docs/sql/add_trades.sql).
// Cruza o Excesso público de cada pessoa com as listas de desejos públicas e cuida das propostas.
export const TRADE_MESSAGE_MAX = 300
export const TRADES_CHANGED = 'trades:changed' // avisa o contador do menu que algo mudou
export const TRADE_CARDS_MAX = 20

// Carta do Excesso (guarda folha + posição para o banco achar o espaço ao concluir a troca)
export type TradeCard = {
  tcgdex_id: string | null
  name: string
  image_url: string | null
  pokemon_id: number | null
  language: string | null
  collection?: string | null
  quantity: number
  folha_id: string | null
  slot: number | null
  take?: number // cópias escolhidas na tela
  match?: 'exact' | 'similar' | 'search' // search = achada pela busca, não pela lista de desejos
}
export type WishCard = { tcgdex_id: string; name: string; image_url: string | null; pokemon_id: number | null; id?: string; user_id?: string }
export type Person = { id: string; name: string | null; excess: TradeCard[]; wishlist: WishCard[]; excessPublic: boolean }
export type Market = { myExcess: TradeCard[]; myWishlist: WishCard[]; people: Person[] }
export type Suggestion = { person: Person; theyHave: TradeCard[]; theyWant: TradeCard[]; both: boolean; score: number }
// Carta como fica guardada na proposta (offer/request, JSON no banco)
export type StoredTradeCard = Pick<TradeCard, 'tcgdex_id' | 'name' | 'image_url' | 'pokemon_id' | 'language' | 'quantity' | 'folha_id' | 'slot'>
export type Trade = Omit<Tables<'trades'>, 'offer' | 'request'> & {
  offer: StoredTradeCard[]; request: StoredTradeCard[]; proposerName: string; receiverName: string
}

const missingTable = (error: { code?: string } | null | undefined) => error?.code === '42P01' || error?.code === 'PGRST205'

// Espaço do Excesso → carta da troca
function excessCard(slot: Slot, folhaId: string, index: number): TradeCard {
  const pokemonId = slot.pokemon_id ?? pokemonIdFromName(slot.notes)
  return {
    tcgdex_id: tcgdexRefOf(slot),
    name: (pokemonId ? pokemonNameById.get(pokemonId) : undefined) ?? slot.notes?.split('·')[0]?.trim() ?? slot.collection ?? 'Carta',
    image_url: slot.image_url ?? null,
    pokemon_id: pokemonId ?? null,
    language: slot.language ?? null,
    collection: slot.collection ?? null,
    quantity: safeQuantity(slot.quantity),
    folha_id: folhaId,
    slot: index,
  }
}

function excessCardsOf(folhas: { id: string; slots: Json }[]): TradeCard[] {
  const cards: TradeCard[] = []
  for (const f of folhas) {
    slotsOf(f.slots).forEach((sl, i) => { if (sl?.image_url) cards.push(excessCard(sl, f.id, i)) })
  }
  return cards
}

const wishCard = <W extends { tcgdex_id: string; name: string; image_url: string | null }>(w: W): W & { pokemon_id: number | null } =>
  ({ ...w, pokemon_id: pokemonIdFromName(w.name) })

// Tudo que o cruzamento precisa, numa carga só
export async function loadMarket(userId: string): Promise<Market | { error: string }> {
  const [myFich, myWish, publicExcess, publicWishSettings] = await Promise.all([
    supabase.from('ficharios').select('id').eq('user_id', userId).eq('name', EXCESSO),
    supabase.from('wishlist').select('id, tcgdex_id, name, image_url').eq('user_id', userId).is('obtained_at', null),
    supabase.from('ficharios').select('id, user_id').eq('name', EXCESSO).eq('is_public', true).neq('user_id', userId).limit(200),
    supabase.from('wishlist_settings').select('id').eq('is_public', true).neq('id', userId).limit(200),
  ])
  if (myFich.error || myWish.error || publicExcess.error || publicWishSettings.error) {
    return { error: (myFich.error ?? myWish.error ?? publicExcess.error ?? publicWishSettings.error)?.message ?? 'Erro ao ler as trocas.' }
  }

  const fichOwner = new Map(publicExcess.data.map(f => [f.id, f.user_id]))
  const fichIds = [...myFich.data.map(f => f.id), ...fichOwner.keys()]
  const wishUsers = publicWishSettings.data.map(s => s.id)
  const [folhasRes, wishRes] = await Promise.all([
    fichIds.length ? supabase.from('folhas').select('id, fichario_id, slots').in('fichario_id', fichIds) : { data: [], error: null },
    wishUsers.length ? supabase.from('wishlist').select('user_id, tcgdex_id, name, image_url').in('user_id', wishUsers).is('obtained_at', null) : { data: [], error: null },
  ])
  const loadErr = folhasRes.error ?? wishRes.error
  if (loadErr) return { error: loadErr.message }

  const myFichIds = new Set(myFich.data.map(f => f.id))
  const people = new Map<string, Person>()
  const person = (id: string): Person => {
    let p = people.get(id)
    if (!p) { p = { id, name: null, excess: [], wishlist: [], excessPublic: false }; people.set(id, p) }
    return p
  }
  const myExcess: TradeCard[] = []
  for (const f of folhasRes.data ?? []) {
    const cards = excessCardsOf([f])
    if (myFichIds.has(f.fichario_id)) myExcess.push(...cards)
    else { const p = person(fichOwner.get(f.fichario_id) as string); p.excessPublic = true; p.excess.push(...cards) }
  }
  for (const id of fichOwner.values()) person(id).excessPublic = true
  for (const w of wishRes.data ?? []) person(w.user_id).wishlist.push(wishCard(w))

  const ids = [...people.keys()]
  if (ids.length) {
    const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids)
    for (const p of data ?? []) person(p.id).name = p.display_name
  }
  return { myExcess, myWishlist: myWish.data.map(wishCard), people: [...people.values()] }
}

// Carta do Excesso casa com um desejo? 'exact' = mesma carta; 'similar' = mesmo Pokémon
function matchKind(card: TradeCard, wish: WishCard): TradeCard['match'] | null {
  if (card.tcgdex_id && wish.tcgdex_id && card.tcgdex_id === wish.tcgdex_id) return 'exact'
  if (card.pokemon_id && wish.pokemon_id && card.pokemon_id === wish.pokemon_id) return 'similar'
  return null
}
function matches(cards: TradeCard[], wishes: WishCard[]): TradeCard[] {
  const out: TradeCard[] = []
  for (const card of cards) {
    let best: TradeCard['match'] | null = null
    for (const w of wishes) {
      const kind = matchKind(card, w)
      if (kind === 'exact') { best = 'exact'; break }
      if (kind) best = kind
    }
    if (best) out.push({ ...card, match: best })
  }
  return out
}

// Sugestões: o que cada pessoa tem que eu quero, e o que eu tenho que ela quer. Quem combina nos dois sentidos vem primeiro
export function buildSuggestions(market: Market): Suggestion[] {
  const score = (list: TradeCard[]) => list.reduce((s, c) => s + (c.match === 'exact' ? 2 : 1), 0)
  return market.people
    .map(p => {
      const theyHave = matches(p.excess, market.myWishlist)
      const theyWant = matches(market.myExcess, p.wishlist)
      return { person: p, theyHave, theyWant, both: theyHave.length > 0 && theyWant.length > 0, score: score(theyHave) + score(theyWant) }
    })
    .filter(s => s.theyHave.length || s.theyWant.length)
    .sort((a, b) => (Number(b.both) - Number(a.both)) || (b.score - a.score))
}

// Busca pelo nome do Pokémon no Excesso público dos outros (qualquer idioma)
export function searchExcess(market: Market, text: string): { person: Person; cards: TradeCard[] }[] {
  const ids = new Set(pokemonIdsMatching(text))
  if (!ids.size) return []
  return market.people
    .map(p => ({ person: p, cards: p.excess.filter(c => c.pokemon_id != null && ids.has(c.pokemon_id)) }))
    .filter(r => r.cards.length)
}

// Cartas como ficam guardadas na proposta (sem campos de tela)
const stored = (c: TradeCard) => ({
  tcgdex_id: c.tcgdex_id ?? null, name: c.name, image_url: c.image_url, pokemon_id: c.pokemon_id ?? null,
  language: c.language ?? null, quantity: Math.min(c.quantity ?? 1, 99, Math.max(1, Math.trunc(c.take ?? 1) || 1)), folha_id: c.folha_id ?? null, slot: c.slot ?? null,
})

export async function proposeTrade({ receiverId, offer, request, message }: {
  receiverId: string; offer: TradeCard[]; request: TradeCard[]; message: string
}): Promise<{ id?: string; error?: string }> {
  if (!offer.length && !request.length) return { error: 'Escolha pelo menos uma carta.' }
  if (offer.length > TRADE_CARDS_MAX || request.length > TRADE_CARDS_MAX) return { error: `No máximo ${TRADE_CARDS_MAX} cartas de cada lado.` }
  const { data, error } = await supabase.from('trades').insert({
    receiver_id: receiverId,
    offer: asJson(offer.map(stored)),
    request: asJson(request.map(stored)),
    message: message.trim().slice(0, TRADE_MESSAGE_MAX) || null,
  }).select('id').single()
  if (error?.code === '23505') return { error: 'Você já tem uma troca em andamento com essa pessoa.' } // trades_one_open_per_pair
  return error ? { error: error.message } : { id: data.id }
}

export async function listTrades(userId: string): Promise<{ trades: Trade[] } | { unavailable: true } | { error: string }> {
  const { data, error } = await supabase.from('trades')
    .select('*')
    .or(`proposer_id.eq.${userId},receiver_id.eq.${userId}`)
    .order('updated_at', { ascending: false })
    .limit(100)
  if (missingTable(error)) return { unavailable: true }
  if (error) return { error: error.message }
  const ids = [...new Set(data.flatMap(t => [t.proposer_id, t.receiver_id]))]
  const { data: profiles } = ids.length ? await supabase.from('profiles').select('id, display_name').in('id', ids) : { data: [] }
  const names = new Map((profiles ?? []).map(p => [p.id, p.display_name]))
  return {
    trades: data.map(t => ({
      ...t,
      offer: (Array.isArray(t.offer) ? t.offer : []) as unknown as StoredTradeCard[],
      request: (Array.isArray(t.request) ? t.request : []) as unknown as StoredTradeCard[],
      proposerName: names.get(t.proposer_id) ?? 'Usuário',
      receiverName: names.get(t.receiver_id) ?? 'Usuário',
    })),
  }
}

type RpcResult = { status?: string; error?: string }
const rpcResult = ({ data, error }: { data: unknown; error: { message: string } | null }): RpcResult =>
  (error ? { error: error.message } : { status: typeof data === 'string' ? data : undefined })

export const respondTrade = async (id: string, accept: boolean) => rpcResult(await supabase.rpc('respond_trade', { p_id: id, p_accept: accept }))
export const cancelTrade = async (id: string) => rpcResult(await supabase.rpc('cancel_trade', { p_id: id }))
export const confirmTrade = async (id: string) => rpcResult(await supabase.rpc('confirm_trade', { p_id: id }))
export const markTradesSeen = async () => rpcResult(await supabase.rpc('mark_trades_seen', {}))

// Contador do menu: propostas recebidas ainda não vistas + trocas aceitas esperando a minha confirmação
export async function tradeActionCount(userId: string): Promise<number | null> {
  const [received, toConfirm] = await Promise.all([
    supabase.from('trades').select('id', { count: 'exact', head: true }).eq('receiver_id', userId).eq('status', 'pending').eq('seen_by_receiver', false),
    supabase.from('trades').select('id', { count: 'exact', head: true }).eq('status', 'accepted')
      .or(`and(proposer_id.eq.${userId},proposer_confirmed.eq.false),and(receiver_id.eq.${userId},receiver_confirmed.eq.false)`),
  ])
  if (received.error || toConfirm.error) return null // erro: o menu mantém o número anterior
  return (received.count ?? 0) + (toConfirm.count ?? 0)
}

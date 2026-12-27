import { pokemonIdFromCardName } from './pokemonNames.ts'

// Base de cartas TCGdex (gratuita, sem chave): https://tcgdex.dev
const API = 'https://api.tcgdex.net/v2'

// ── Respostas da API (só os campos usados; a resposta não é confiável, por isso tudo opcional) ──
type ApiCardBrief = { id: string; localId: string; name: string; image?: string | null }
type ApiCardCount = { official?: number; total?: number }
type ApiSetBrief = { id: string; name: string; logo?: string | null; cardCount?: ApiCardCount }
type ApiSet = ApiSetBrief & {
  cards?: ApiCardBrief[]
  serie?: { name?: string }
  releaseDate?: string
  abbreviation?: { official?: string }
}
type ApiAttack = { name?: string; cost?: string[]; damage?: string | number; effect?: string }
type ApiCard = ApiCardBrief & {
  category?: string
  stage?: string // Basic | Stage1 | Stage2 (Pokémon)
  dexId?: number[]
  rarity?: string
  energyType?: string
  hp?: number | string
  set?: { name?: string; cardCount?: ApiCardCount }
  legal?: { standard?: boolean; expanded?: boolean } | null
  abilities?: { name?: string; effect?: string }[]
  attacks?: ApiAttack[]
}

// Carta encontrada na busca (pt + en juntas)
export type CardResult = {
  id: string
  localId: string
  total: number | null
  name: string
  englishName: string | null
  setName: string
  image: string | null
  lang: string
}
// Carta escolhida no formato do CardForm / decks
export type CardDetails = {
  pokemonId: number | null
  image_url: string | null
  collection: string | null
  rarity: string | null
  language: string
  name: string | null
  category: string | null
  energyType: string | null
  hp: number | null
  tcgdexId: string
  localId: string
  setName: string | null
  notes: string
}
export type CardInput = { id: string; localId: string; lang: string; name?: string | null; image?: string | null; setName?: string | null; total?: number | null }

const stripZeros = (n: unknown) => String(n ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase()
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// Tenta de novo em falhas de rede passageiras (celular voltando do segundo plano, troca de Wi-Fi/4G)
// strict: falha do servidor (5xx/429) vira erro em vez de null, para não confundir com "não existe" (404)
async function get<T>(path: string, retries = 2, strict = false): Promise<T | null> {
  try {
    const res = await fetch(`${API}${path}`)
    if (res.ok) return res.json() as Promise<T>
    if (res.status < 500 && res.status !== 429) return null
  } catch (err) {
    if (retries === 0) throw err
  }
  if (retries === 0) {
    if (strict) throw new Error('A TCGdex não respondeu. Tente de novo em instantes.')
    return null
  }
  await sleep(600)
  return get<T>(path, retries - 1, strict)
}

const setsCache: Record<string, Promise<Map<string, ApiSetBrief>>> = {}
function getSets(lang: string): Promise<Map<string, ApiSetBrief>> {
  // Uma falha não pode ficar guardada no cache: senão todas as buscas seguintes dão erro até recarregar a página
  setsCache[lang] ??= get<ApiSetBrief[]>(`/${lang}/sets`)
    .then(sets => {
      if (!sets) throw new Error('sets indisponíveis')
      return new Map(sets.map(s => [s.id, s]))
    })
    .catch(err => { delete setsCache[lang]; throw err })
  return setsCache[lang]
}

// "019/114" → { number: '19', total: 114 } · "019" → { number: '19', total: null }
export function parseCardNumber(text: string): { number: string; total: number | null } | null {
  const match = String(text).match(/^\s*(\d+)\s*(?:\/\s*(\d*)\s*)?$/)
  if (!match) return null
  return { number: stripZeros(match[1]), total: match[2] ? parseInt(match[2], 10) : null }
}

const setIdOf = (card: ApiCardBrief) => card.id.slice(0, card.id.length - card.localId.length - 1)

// Cartas com aquele número (ex: 019/xxx). Sem o total, também traz as coleções que têm aquele total (xxx/019)
export async function findCardsByNumber({ number, total }: { number: string; total: number | null }): Promise<CardResult[]> {
  const [ptSets, enSets] = await Promise.all([getSets('pt'), getSets('en')])

  // A busca da TCGdex por número é "contém" (19 traz 119, 190...), então filtramos aqui
  const [ptCards, enCards] = await Promise.all([
    get<ApiCardBrief[]>(`/pt/cards?localId=${number}`),
    get<ApiCardBrief[]>(`/en/cards?localId=${number}`),
  ])
  const byNumber = (list: ApiCardBrief[] | null) => (list ?? []).filter(c => stripZeros(c.localId) === number)

  // Coleções cujo total é o número digitado (ex: 014/019)
  let byTotal: { pt: ApiCardBrief[]; en: ApiCardBrief[] } = { pt: [], en: [] }
  if (total == null) {
    const setsWithTotal = [...enSets.values()].filter(s => String(s.cardCount?.official) === number)
    const details = await Promise.all(setsWithTotal.flatMap(s => [get<ApiSet>(`/pt/sets/${s.id}`), get<ApiSet>(`/en/sets/${s.id}`)]))
    byTotal = {
      pt: details.filter((_, i) => i % 2 === 0).flatMap(d => d?.cards ?? []),
      en: details.filter((_, i) => i % 2 === 1).flatMap(d => d?.cards ?? []),
    }
  }

  return mergeLanguages({
    pt: [...byNumber(ptCards), ...byTotal.pt],
    en: [...byNumber(enCards), ...byTotal.en],
  }, ptSets, enSets).filter(c => total == null || c.total === total)
}

// Cartas cujo nome contém o texto (em português ou inglês).
// strict: falha da TCGdex vira erro (não "nenhuma carta"); englishOnly: só em inglês (importação do PTCGL)
export async function findCardsByName(name: string, { strict = false, englishOnly = false } = {}): Promise<CardResult[]> {
  const q = encodeURIComponent(name.trim())
  const [ptSets, enSets, ptCards, enCards] = await Promise.all([
    englishOnly ? new Map<string, ApiSetBrief>() : getSets('pt'),
    getSets('en'),
    englishOnly ? [] : get<ApiCardBrief[]>(`/pt/cards?name=${q}`, 2, strict),
    get<ApiCardBrief[]>(`/en/cards?name=${q}`, 2, strict),
  ])
  const results = mergeLanguages({ pt: ptCards ?? [], en: enCards ?? [] }, ptSets, enSets)

  // Nomes que mudam na tradução (ex: Juiz → Judge): busca o nome em inglês carta a carta, se forem poucas
  const missing = results.filter(c => !c.englishName && /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/.test(c.id))
  if (missing.length > 0 && missing.length <= 40) {
    await Promise.all(missing.map(async c => {
      c.englishName = (await get<ApiCard>(`/en/cards/${encodeURIComponent(c.id)}`))?.name ?? null
    }))
  }
  return results
}

type Merged = { id: string; localId: string; setId: string; ptName?: string; enName?: string; ptImage?: string | null; enImage?: string | null }

function mergeLanguages(lists: { pt: ApiCardBrief[]; en: ApiCardBrief[] }, ptSets: Map<string, ApiSetBrief>, enSets: Map<string, ApiSetBrief>): CardResult[] {
  const merged = new Map<string, Merged>()
  for (const lang of ['pt', 'en'] as const) {
    for (const card of lists[lang]) {
      const entry = merged.get(card.id) ?? { id: card.id, localId: card.localId, setId: setIdOf(card) }
      if (lang === 'pt') { entry.ptName = card.name; entry.ptImage = card.image } else { entry.enName = card.name; entry.enImage = card.image }
      merged.set(card.id, entry)
    }
  }

  return [...merged.values()]
    .map(c => {
      const set = ptSets.get(c.setId) ?? enSets.get(c.setId)
      return {
        id: c.id,
        localId: c.localId,
        total: set?.cardCount?.official ?? null,
        name: (c.ptName ?? c.enName) as string,
        englishName: c.enName ?? null,
        setName: set?.name ?? c.setId,
        image: c.ptImage ?? c.enImage ?? null,
        lang: c.ptName ? 'pt' : 'en',
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.setName.localeCompare(b.setName))
}

const RARITY_RULES: [RegExp, string][] = [
  [/secret|hyper|special illustration|gold|secreta|hiper|ilustração especial/i, 'SECRET_RARE'],
  [/ultra|double|illustration|ace|shiny|radiant|amazing|ilustração|dupla|brilhante/i, 'ULTRA_RARE'],
  [/holo/i, 'HOLO_RARE'],
  [/uncommon|incomum/i, 'UNCOMMON'],
  [/common|comum/i, 'COMMON'],
  [/rare|rara/i, 'RARE'],
]

function mapRarity(rarity: string | null | undefined): string | null {
  if (!rarity) return null
  return RARITY_RULES.find(([re]) => re.test(rarity))?.[1] ?? null
}

export const VARIANT_LANGS = [
  { lang: 'pt', label: 'PT-BR', flag: '🇧🇷' },
  { lang: 'en', label: 'EN',   flag: '🇺🇸' },
  { lang: 'ja', label: 'JA',   flag: '🇯🇵' },
  { lang: 'ko', label: 'KO',   flag: '🇰🇷' },
  { lang: 'fr', label: 'FR',   flag: '🇫🇷' },
  { lang: 'de', label: 'DE',   flag: '🇩🇪' },
  { lang: 'es', label: 'ES',   flag: '🇪🇸' },
  { lang: 'it', label: 'IT',   flag: '🇮🇹' },
]
export type CardVariant<C> = { lang: string; label: string; flag: string; card: C & { lang: string; image: string | null | undefined } }

// Retorna todas as versões de idioma disponíveis para uma carta
export async function fetchCardVariants<C extends { id: string; image?: string | null }>(card: C): Promise<CardVariant<C>[]> {
  const results = await Promise.allSettled(
    VARIANT_LANGS.map(async ({ lang, label, flag }) => {
      const data = await get<ApiCard>(`/${lang}/cards/${encodeURIComponent(card.id)}`)
      if (!data) return null
      return { lang, label, flag, card: { ...card, lang, image: data.image ?? card.image } }
    })
  )
  return results.flatMap(r => (r.status === 'fulfilled' && r.value ? [r.value] : []))
}

// Idioma da TCGdex → valor do campo "Idioma" do CardForm (fr, de, es, it… viram "Outro")
const LANG_MAP: Record<string, string> = { pt: 'PT_BR', en: 'EN', ja: 'JA', ko: 'KO' }

// Detalhes da carta escolhida no formato do CardForm
export async function getCardDetails(card: CardInput): Promise<CardDetails> {
  const [detail, english] = await Promise.all([
    get<ApiCard>(`/${card.lang}/cards/${encodeURIComponent(card.id)}`),
    card.lang === 'en' ? null : get<ApiCard>(`/en/cards/${encodeURIComponent(card.id)}`),
  ])
  const info = detail ?? english
  const category = english?.category ?? info?.category ?? null // Pokemon | Trainer | Energy
  // Sets recém-lançados (ex.: Reinado Delta) chegam sem dexId: nesse caso o Pokémon vem do nome da carta
  const isPokemon = /^pok[eé]mon$/i.test(category ?? '')
  const pokemonId = info?.dexId?.[0] ?? english?.dexId?.[0]
    ?? (isPokemon ? pokemonIdFromCardName(english?.name ?? info?.name ?? card.name) : null)
  return {
    pokemonId,
    image_url: isTcgdexAsset(card.image) ? `${card.image}/high.webp` : null,
    collection: info?.set?.name ?? card.setName ?? null,
    rarity: mapRarity(english?.rarity ?? info?.rarity),
    language: LANG_MAP[card.lang] ?? 'OTHER',
    // Usados pelos decks: separar Pokémon/Treinador/Energia e escolher a capa
    name: info?.name ?? card.name ?? null,
    category,
    energyType: english?.energyType ?? info?.energyType ?? null, // Basic | Special
    hp: Number(info?.hp ?? english?.hp) || null,
    tcgdexId: card.id,
    localId: card.localId,
    setName: info?.set?.name ?? card.setName ?? null,
    notes: `${card.localId}/${card.total ?? '?'}`,
  }
}

// ── Modo coleção por set (/sets) ─────────────────────────────────────────────

// Só imagens do próprio servidor da TCGdex (a resposta da API não é confiável para src)
const isTcgdexAsset = (url: unknown): url is string => typeof url === 'string' && url.startsWith('https://assets.tcgdex.net/')
const assetUrl = (base: unknown, ext: string) => (isTcgdexAsset(base) ? `${base}.${ext}` : null)
// Mesmo formato aceito em lib/sets.js (splitTcgdexId)
const VALID_SET_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/

export type SetSummary = { id: string; name: string; englishName: string | null; logo: string | null; official: number; total: number }
export type SetCard = { id: string; localId: string; name: string; image: string | null; image_url: string | null }
export type SetWithCards = {
  id: string
  name: string
  logo: string | null
  serie: string | null
  releaseDate: string | null
  official: number
  total: number
  partial: boolean
  cards: SetCard[]
}

// Total do set igual na lista e no detalhe: o maior entre o total e o oficial informados
const setTotal = (counts: ApiCardCount | undefined) => Math.max(counts?.total ?? 0, counts?.official ?? 0)

// Todos os sets (nome em português quando houver), mais novos primeiro
export async function listSets(): Promise<SetSummary[]> {
  // Um idioma fora do ar não derruba a lista: usa o que respondeu
  const [ptRes, enRes] = await Promise.allSettled([getSets('pt'), getSets('en')])
  if (ptRes.status === 'rejected' && enRes.status === 'rejected') throw enRes.reason
  const ptSets = ptRes.status === 'fulfilled' ? ptRes.value : new Map<string, ApiSetBrief>()
  const enSets = enRes.status === 'fulfilled' ? enRes.value : new Map<string, ApiSetBrief>()
  const ids = [...enSets.keys(), ...[...ptSets.keys()].filter(id => !enSets.has(id))]
  return ids.map(id => {
    const pt = ptSets.get(id)
    const en = enSets.get(id)
    const counts = (en ?? pt)?.cardCount ?? {}
    return {
      id,
      name: (pt?.name ?? en?.name) as string,
      englishName: en?.name ?? null, // busca por "Base Set" acha "Coleção Básica"
      logo: assetUrl(pt?.logo ?? en?.logo, 'webp'),
      official: counts.official ?? 0,
      total: setTotal(counts),
    }
  }).reverse()
}

// Set com todas as cartas (pt + en juntas; imagem em português quando existir). null = set desconhecido
export async function getSetCards(setId: unknown): Promise<SetWithCards | null> {
  if (typeof setId !== 'string' || !VALID_SET_ID.test(setId) || setId.includes('..')) return null
  const path = `/sets/${encodeURIComponent(setId)}`
  const [ptRes, enRes] = await Promise.allSettled([get<ApiSet>(`/pt${path}`, 2, true), get<ApiSet>(`/en${path}`, 2, true)])
  // Os dois idiomas falharam: erro (com "tentar de novo"), não "set não encontrado"
  if (ptRes.status === 'rejected' && enRes.status === 'rejected') throw enRes.reason
  // Só aceita a resposta do set pedido, com lista de cartas
  const valid = (r: PromiseSettledResult<ApiSet | null>) => (r.status === 'fulfilled' && r.value?.id === setId && Array.isArray(r.value.cards) ? r.value : null)
  const pt = valid(ptRes)
  const en = valid(enRes)
  const info = en ?? pt
  if (!info) return null
  const cards = new Map<string, Omit<SetCard, 'image_url'>>()
  for (const c of en?.cards ?? []) cards.set(c.id, { id: c.id, localId: c.localId, name: c.name, image: c.image ?? null })
  for (const c of pt?.cards ?? []) {
    const prev = cards.get(c.id)
    cards.set(c.id, { id: c.id, localId: c.localId, name: c.name, image: c.image ?? prev?.image ?? null })
  }
  const counts = info.cardCount ?? {}
  return {
    id: setId,
    name: pt?.name ?? info.name,
    logo: assetUrl(pt?.logo ?? en?.logo, 'webp'),
    serie: (pt ?? en)?.serie?.name ?? null,
    releaseDate: info.releaseDate ?? null,
    official: counts.official ?? 0,
    total: setTotal(counts),
    partial: enRes.status === 'rejected', // inglês falhou: pode faltar carta que só existe em inglês
    cards: [...cards.values()].map(c => ({ ...c, image_url: isTcgdexAsset(c.image) ? `${c.image}/high.webp` : null })),
  }
}

// ── Listas do Pokémon TCG Live (importar / exportar deck) ────────────────────

// Siglas de promo do PTCGL que a TCGdex registra com outro nome
const PTCGL_PROMO_CODES: Record<string, string> = { 'PR-SV': 'SVP', 'PR-SW': 'SWSHP', 'PR-SM': 'SMP', 'PR-XY': 'XYP', 'PR-BLW': 'BWP', 'PR-HS': 'HGSSP', 'PR-DPP': 'DPP' }
const TCGDEX_TO_PTCGL: Record<string, string> = Object.fromEntries(Object.entries(PTCGL_PROMO_CODES).map(([ptcgl, tcgdex]) => [tcgdex, ptcgl]))
const SET_CODE = /^[A-Z][A-Z0-9]{1,5}(-[A-Z0-9]{1,4})?$/

// Uma consulta por sigla/set/carta durante a sessão; falha não fica guardada (tenta de novo na próxima vez)
function cached<T>(map: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let value = map.get(key)
  if (!value) {
    value = load().catch(err => { map.delete(key); throw err })
    map.set(key, value)
  }
  return value
}

// Sigla oficial (SVI, PAL, MEW, PR-SV…) → id do set na TCGdex (sv01…) ou null se não existir
const setByCode = new Map<string, Promise<string | null>>()
export function findSetByCode(code: string | null | undefined): Promise<string | null> {
  const ptcgl = String(code ?? '').toUpperCase()
  if (!SET_CODE.test(ptcgl)) return Promise.resolve(null)
  const official = PTCGL_PROMO_CODES[ptcgl] ?? ptcgl
  return cached(setByCode, official, async () => {
    const list = await get<ApiSetBrief[]>(`/en/sets?abbreviation.official=eq:${encodeURIComponent(official)}`, 2, true)
    const id = Array.isArray(list) ? list[0]?.id : null
    return typeof id === 'string' && VALID_SET_ID.test(id) ? id : null
  })
}

export type EnglishSetCard = { id: string; localId: string; name: string; image: string | null }
type EnglishSet = { id: string; name: string; code: string | null; cards: EnglishSetCard[] }

// Set em inglês (como no PTCGL) ou null
const englishSets = new Map<string, Promise<EnglishSet | null>>()
function getEnglishSet(setId: unknown): Promise<EnglishSet | null> {
  if (typeof setId !== 'string' || !VALID_SET_ID.test(setId) || setId.includes('..')) return Promise.resolve(null)
  return cached(englishSets, setId, async () => {
    const d = await get<ApiSet>(`/en/sets/${encodeURIComponent(setId)}`, 2, true)
    if (d?.id !== setId || !Array.isArray(d.cards)) return null
    return {
      id: setId,
      name: String(d.name ?? setId),
      code: d.abbreviation?.official ?? null,
      cards: d.cards.map(c => ({ id: c.id, localId: c.localId, name: c.name, image: isTcgdexAsset(c.image) ? c.image : null })),
    }
  })
}

export async function getSetCardList(setId: string): Promise<EnglishSetCard[]> {
  return (await getEnglishSet(setId))?.cards ?? []
}

// Sigla que o PTCGL usa para o set (sv01 → SVI, svp → PR-SV) ou null
export async function setCodeOf(setId: string): Promise<string | null> {
  const code = (await getEnglishSet(setId))?.code
  return code ? (TCGDEX_TO_PTCGL[code] ?? code) : null
}

const CARD_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/

// Carta em inglês (nome que o PTCGL reconhece, tipo, imagem) ou null
const englishCards = new Map<string, Promise<ApiCard | null>>()
export function getEnglishCard(cardId: unknown): Promise<ApiCard | null> {
  if (typeof cardId !== 'string' || !CARD_ID.test(cardId)) return Promise.resolve(null)
  return cached(englishCards, cardId, () => get<ApiCard>(`/en/cards/${encodeURIComponent(cardId)}`, 2, true).then(d => (d?.id === cardId ? d : null)))
}

// Nome da carta (em português; se não houver, em inglês) para quem só tem o id, ex.: espaços do Excesso cadastrados em lote
const cardNames = new Map<string, Promise<string | null>>()
export function getCardName(cardId: unknown): Promise<string | null> {
  if (typeof cardId !== 'string' || !CARD_ID.test(cardId)) return Promise.resolve(null)
  const path = `/cards/${encodeURIComponent(cardId)}`
  return cached(cardNames, cardId, async () => {
    const valid = (d: ApiCard | null) => (d?.id === cardId && typeof d.name === 'string' ? d.name.slice(0, 120) : null)
    return valid(await get<ApiCard>(`/pt${path}`)) ?? valid(await get<ApiCard>(`/en${path}`))
  })
}

// ── Legalidade em Standard / Expanded (decks) ────────────────────────────────

export type TcgdexLegality = {
  standard: boolean
  expanded: boolean
  name: string | null
  category: string | null
  hp: number | null
  gameText: string | null
}

const MAX_REPRINT_CANDIDATES = 40
const legalities = new Map<string, Promise<TcgdexLegality | null>>()
const legalReprints = new Map<string, Promise<string | null>>()

// "Texto de jogo" de um Pokémon (HP, habilidades e ataques): reimpressão só vale com o mesmo texto.
// Ignora acento, aspas curvas, pontuação e espaços (mudam entre impressões sem mudar a regra).
const clean = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[‘’“”'"]/g, '').replace(/[^\p{L}\p{N}+×x-]+/gu, ' ').trim()
function gameText(d: ApiCard): string | null {
  if (d.category !== 'Pokemon') return null
  const abilities = (d.abilities ?? []).map(a => [clean(a.name), clean(a.effect)])
  const attacks = (d.attacks ?? []).map(a => [clean(a.name), [...(a.cost ?? [])].sort().join(','), clean(a.damage), clean(a.effect)])
  return JSON.stringify([d.hp ?? null, abilities, attacks])
}

// Campo `legal` da impressão ou null (desconhecida)
export function getCardLegality(cardId: unknown): Promise<TcgdexLegality | null> {
  if (typeof cardId !== 'string' || !CARD_ID.test(cardId)) return Promise.resolve(null)
  return cached(legalities, cardId, async () => {
    const d = await get<ApiCard>(`/en/cards/${encodeURIComponent(cardId)}`, 2, true)
    // Sem o campo `legal`, não dá para dizer: "não verificada" (null), não "ilegal"
    if (d?.id !== cardId || typeof d.legal !== 'object' || d.legal === null) return null
    return {
      standard: d.legal.standard === true, expanded: d.legal.expanded === true,
      name: typeof d.name === 'string' ? d.name : null, category: d.category ?? null,
      hp: Number.isInteger(d.hp) ? d.hp as number : null, gameText: gameText(d),
    }
  })
}

// Outra impressão legal no formato com o mesmo nome (em inglês): id ou null.
// Pokémon (gameText) precisa também do mesmo HP, habilidades e ataques (regra oficial das reimpressões).
// hp (Pokémon) já filtra na busca, para conferir menos candidatas.
export function findLegalReprint(name: unknown, format: string, text: string | null = null, hp: number | null = null): Promise<string | null> {
  if (typeof name !== 'string' || !name.trim() || (format !== 'standard' && format !== 'expanded')) return Promise.resolve(null)
  return cached(legalReprints, `${format}|${name}|${hp ?? ''}|${text ?? ''}`, async () => {
    const hpFilter = text && Number.isInteger(hp) ? `&hp=eq:${hp}` : ''
    const list = await get<ApiCardBrief[]>(`/en/cards?name=eq:${encodeURIComponent(name)}&legal.${format}=true${hpFilter}`, 2, true)
    const ids = (Array.isArray(list) ? list : []).map(c => c?.id).filter((id): id is string => typeof id === 'string' && CARD_ID.test(id))
    if (!text) return ids[0] ?? null
    for (const id of ids.slice(0, MAX_REPRINT_CANDIDATES)) {
      const info = await getCardLegality(id)
      if (info?.[format] && info.gameText === text) return id
    }
    return null
  })
}

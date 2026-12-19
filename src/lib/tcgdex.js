import { pokemonIdFromCardName } from './pokemonNames'

// Base de cartas TCGdex (gratuita, sem chave): https://tcgdex.dev
const API = 'https://api.tcgdex.net/v2'

const stripZeros = n => String(n ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase()

// Tenta de novo em falhas de rede passageiras (celular voltando do segundo plano, troca de Wi-Fi/4G)
// strict: falha do servidor (5xx/429) vira erro em vez de null, para não confundir com "não existe" (404)
async function get(path, retries = 2, strict = false) {
  try {
    const res = await fetch(`${API}${path}`)
    if (res.ok) return res.json()
    if (res.status < 500 && res.status !== 429) return null
  } catch (err) {
    if (retries === 0) throw err
  }
  if (retries === 0) {
    if (strict) throw new Error('A TCGdex não respondeu. Tente de novo em instantes.')
    return null
  }
  await new Promise(r => setTimeout(r, 600))
  return get(path, retries - 1, strict)
}

const setsCache = {}
function getSets(lang) {
  // Uma falha não pode ficar guardada no cache: senão todas as buscas seguintes dão erro até recarregar a página
  setsCache[lang] ??= get(`/${lang}/sets`)
    .then(sets => {
      if (!sets) throw new Error('sets indisponíveis')
      return new Map(sets.map(s => [s.id, s]))
    })
    .catch(err => { delete setsCache[lang]; throw err })
  return setsCache[lang]
}

// "019/114" → { number: '19', total: 114 } · "019" → { number: '19', total: null }
export function parseCardNumber(text) {
  const match = String(text).match(/^\s*(\d+)\s*(?:\/\s*(\d*)\s*)?$/)
  if (!match) return null
  return { number: stripZeros(match[1]), total: match[2] ? parseInt(match[2], 10) : null }
}

const setIdOf = card => card.id.slice(0, card.id.length - card.localId.length - 1)

// Cartas com aquele número (ex: 019/xxx). Sem o total, também traz as coleções que têm aquele total (xxx/019)
export async function findCardsByNumber({ number, total }) {
  const [ptSets, enSets] = await Promise.all([getSets('pt'), getSets('en')])

  // A busca da TCGdex por número é "contém" (19 traz 119, 190...), então filtramos aqui
  const [ptCards, enCards] = await Promise.all([
    get(`/pt/cards?localId=${number}`),
    get(`/en/cards?localId=${number}`),
  ])
  const byNumber = list => (list ?? []).filter(c => stripZeros(c.localId) === number)

  // Coleções cujo total é o número digitado (ex: 014/019)
  let byTotal = { pt: [], en: [] }
  if (total == null) {
    const setsWithTotal = [...enSets.values()].filter(s => String(s.cardCount?.official) === number)
    const details = await Promise.all(setsWithTotal.flatMap(s => [get(`/pt/sets/${s.id}`), get(`/en/sets/${s.id}`)]))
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
export async function findCardsByName(name, { strict = false, englishOnly = false } = {}) {
  const q = encodeURIComponent(name.trim())
  const [ptSets, enSets, ptCards, enCards] = await Promise.all([
    englishOnly ? new Map() : getSets('pt'),
    getSets('en'),
    englishOnly ? [] : get(`/pt/cards?name=${q}`, 2, strict),
    get(`/en/cards?name=${q}`, 2, strict),
  ])
  const results = mergeLanguages({ pt: ptCards ?? [], en: enCards ?? [] }, ptSets, enSets)

  // Nomes que mudam na tradução (ex: Juiz → Judge): busca o nome em inglês carta a carta, se forem poucas
  const missing = results.filter(c => !c.englishName && /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/.test(c.id))
  if (missing.length > 0 && missing.length <= 40) {
    await Promise.all(missing.map(async c => {
      c.englishName = (await get(`/en/cards/${encodeURIComponent(c.id)}`))?.name ?? null
    }))
  }
  return results
}

function mergeLanguages(lists, ptSets, enSets) {
  const merged = new Map()
  for (const lang of ['pt', 'en']) {
    for (const card of lists[lang]) {
      const entry = merged.get(card.id) ?? { id: card.id, localId: card.localId, setId: setIdOf(card) }
      entry[`${lang}Name`] = card.name
      entry[`${lang}Image`] = card.image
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
        name: c.ptName ?? c.enName,
        englishName: c.enName ?? null,
        setName: set?.name ?? c.setId,
        image: c.ptImage ?? c.enImage ?? null,
        lang: c.ptName ? 'pt' : 'en',
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.setName.localeCompare(b.setName))
}

const RARITY_RULES = [
  [/secret|hyper|special illustration|gold|secreta|hiper|ilustração especial/i, 'SECRET_RARE'],
  [/ultra|double|illustration|ace|shiny|radiant|amazing|ilustração|dupla|brilhante/i, 'ULTRA_RARE'],
  [/holo/i, 'HOLO_RARE'],
  [/uncommon|incomum/i, 'UNCOMMON'],
  [/common|comum/i, 'COMMON'],
  [/rare|rara/i, 'RARE'],
]

function mapRarity(rarity) {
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

// Retorna todas as versões de idioma disponíveis para uma carta
export async function fetchCardVariants(card) {
  const results = await Promise.allSettled(
    VARIANT_LANGS.map(async ({ lang, label, flag }) => {
      const data = await get(`/${lang}/cards/${encodeURIComponent(card.id)}`)
      if (!data) return null
      return { lang, label, flag, card: { ...card, lang, image: data.image ?? card.image } }
    })
  )
  return results.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value)
}

// Idioma da TCGdex → valor do campo "Idioma" do CardForm (fr, de, es, it… viram "Outro")
const LANG_MAP = { pt: 'PT_BR', en: 'EN', ja: 'JA', ko: 'KO' }

// Detalhes da carta escolhida no formato do CardForm
export async function getCardDetails(card) {
  const [detail, english] = await Promise.all([
    get(`/${card.lang}/cards/${encodeURIComponent(card.id)}`),
    card.lang === 'en' ? null : get(`/en/cards/${encodeURIComponent(card.id)}`),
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
    collection: info?.set?.name ?? card.setName,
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
const isTcgdexAsset = url => typeof url === 'string' && url.startsWith('https://assets.tcgdex.net/')
const assetUrl = (base, ext) => (isTcgdexAsset(base) ? `${base}.${ext}` : null)
// Mesmo formato aceito em lib/sets.js (splitTcgdexId)
const VALID_SET_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/

// Todos os sets (nome em português quando houver), mais novos primeiro: [{ id, name, englishName, logo, official, total }]
// Total do set igual na lista e no detalhe: o maior entre o total e o oficial informados
const setTotal = counts => Math.max(counts?.total ?? 0, counts?.official ?? 0)

export async function listSets() {
  // Um idioma fora do ar não derruba a lista: usa o que respondeu
  const [ptRes, enRes] = await Promise.allSettled([getSets('pt'), getSets('en')])
  if (ptRes.status === 'rejected' && enRes.status === 'rejected') throw enRes.reason
  const ptSets = ptRes.status === 'fulfilled' ? ptRes.value : new Map()
  const enSets = enRes.status === 'fulfilled' ? enRes.value : new Map()
  const ids = [...enSets.keys(), ...[...ptSets.keys()].filter(id => !enSets.has(id))]
  return ids.map(id => {
    const pt = ptSets.get(id)
    const en = enSets.get(id)
    const counts = (en ?? pt).cardCount ?? {}
    return {
      id,
      name: pt?.name ?? en.name,
      englishName: en?.name ?? null, // busca por "Base Set" acha "Coleção Básica"
      logo: assetUrl(pt?.logo ?? en?.logo, 'webp'),
      official: counts.official ?? 0,
      total: setTotal(counts),
    }
  }).reverse()
}

// Set com todas as cartas (pt + en juntas; imagem em português quando existir). null = set desconhecido
export async function getSetCards(setId) {
  if (typeof setId !== 'string' || !VALID_SET_ID.test(setId) || setId.includes('..')) return null
  const path = `/sets/${encodeURIComponent(setId)}`
  const [ptRes, enRes] = await Promise.allSettled([get(`/pt${path}`, 2, true), get(`/en${path}`, 2, true)])
  // Os dois idiomas falharam: erro (com "tentar de novo"), não "set não encontrado"
  if (ptRes.status === 'rejected' && enRes.status === 'rejected') throw enRes.reason
  // Só aceita a resposta do set pedido, com lista de cartas
  const valid = r => (r.status === 'fulfilled' && r.value?.id === setId && Array.isArray(r.value.cards) ? r.value : null)
  const pt = valid(ptRes)
  const en = valid(enRes)
  const info = en ?? pt
  if (!info) return null
  const cards = new Map()
  for (const c of en?.cards ?? []) cards.set(c.id, { id: c.id, localId: c.localId, name: c.name, image: c.image ?? null })
  for (const c of pt?.cards ?? []) {
    const prev = cards.get(c.id)
    cards.set(c.id, { id: c.id, localId: c.localId, name: c.name, image: c.image ?? prev?.image ?? null })
  }
  const counts = info.cardCount ?? {}
  return {
    id: setId,
    name: pt?.name ?? en.name,
    logo: assetUrl(pt?.logo ?? en?.logo, 'webp'),
    serie: (pt ?? en).serie?.name ?? null,
    releaseDate: info.releaseDate ?? null,
    official: counts.official ?? 0,
    total: setTotal(counts),
    partial: enRes.status === 'rejected', // inglês falhou: pode faltar carta que só existe em inglês
    cards: [...cards.values()].map(c => ({ ...c, image_url: isTcgdexAsset(c.image) ? `${c.image}/high.webp` : null })),
  }
}

// ── Listas do Pokémon TCG Live (importar / exportar deck) ────────────────────

// Siglas de promo do PTCGL que a TCGdex registra com outro nome
const PTCGL_PROMO_CODES = { 'PR-SV': 'SVP', 'PR-SW': 'SWSHP', 'PR-SM': 'SMP', 'PR-XY': 'XYP', 'PR-BLW': 'BWP', 'PR-HS': 'HGSSP', 'PR-DPP': 'DPP' }
const TCGDEX_TO_PTCGL = Object.fromEntries(Object.entries(PTCGL_PROMO_CODES).map(([ptcgl, tcgdex]) => [tcgdex, ptcgl]))
const SET_CODE = /^[A-Z][A-Z0-9]{1,5}(-[A-Z0-9]{1,4})?$/

// Uma consulta por sigla/set/carta durante a sessão; falha não fica guardada (tenta de novo na próxima vez)
function cached(map, key, load) {
  if (!map.has(key)) map.set(key, load().catch(err => { map.delete(key); throw err }))
  return map.get(key)
}

// Sigla oficial (SVI, PAL, MEW, PR-SV…) → id do set na TCGdex (sv01…) ou null se não existir
const setByCode = new Map()
export function findSetByCode(code) {
  const ptcgl = String(code ?? '').toUpperCase()
  if (!SET_CODE.test(ptcgl)) return Promise.resolve(null)
  const official = PTCGL_PROMO_CODES[ptcgl] ?? ptcgl
  return cached(setByCode, official, async () => {
    const list = await get(`/en/sets?abbreviation.official=eq:${encodeURIComponent(official)}`, 2, true)
    const id = Array.isArray(list) ? list[0]?.id : null
    return typeof id === 'string' && VALID_SET_ID.test(id) ? id : null
  })
}

// Set em inglês (como no PTCGL): { id, name, code, cards: [{ id, localId, name, image }] } ou null
const englishSets = new Map()
function getEnglishSet(setId) {
  if (typeof setId !== 'string' || !VALID_SET_ID.test(setId) || setId.includes('..')) return Promise.resolve(null)
  return cached(englishSets, setId, async () => {
    const d = await get(`/en/sets/${encodeURIComponent(setId)}`, 2, true)
    if (d?.id !== setId || !Array.isArray(d.cards)) return null
    return {
      id: setId,
      name: String(d.name ?? setId),
      code: d.abbreviation?.official ?? null,
      cards: d.cards.map(c => ({ id: c.id, localId: c.localId, name: c.name, image: isTcgdexAsset(c.image) ? c.image : null })),
    }
  })
}

export async function getSetCardList(setId) {
  return (await getEnglishSet(setId))?.cards ?? []
}

// Sigla que o PTCGL usa para o set (sv01 → SVI, svp → PR-SV) ou null
export async function setCodeOf(setId) {
  const code = (await getEnglishSet(setId))?.code
  return code ? (TCGDEX_TO_PTCGL[code] ?? code) : null
}

// Carta em inglês (nome que o PTCGL reconhece, tipo, imagem) ou null
const englishCards = new Map()
export function getEnglishCard(cardId) {
  if (typeof cardId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/.test(cardId)) return Promise.resolve(null)
  return cached(englishCards, cardId, () => get(`/en/cards/${encodeURIComponent(cardId)}`, 2, true).then(d => (d?.id === cardId ? d : null)))
}

// Nome da carta (em português; se não houver, em inglês) para quem só tem o id, ex.: espaços do Excesso cadastrados em lote
const cardNames = new Map()
export function getCardName(cardId) {
  if (typeof cardId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/.test(cardId)) return Promise.resolve(null)
  const path = `/cards/${encodeURIComponent(cardId)}`
  return cached(cardNames, cardId, async () => {
    const valid = d => (d?.id === cardId && typeof d.name === 'string' ? d.name.slice(0, 120) : null)
    return valid(await get(`/pt${path}`)) ?? valid(await get(`/en${path}`))
  })
}

// ── Legalidade em Standard / Expanded (decks) ────────────────────────────────

const CARD_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}-[A-Za-z0-9]{1,8}$/
const MAX_REPRINT_CANDIDATES = 40
const legalities = new Map()
const legalReprints = new Map()

// "Texto de jogo" de um Pokémon (HP, habilidades e ataques): reimpressão só vale com o mesmo texto.
// Ignora acento, aspas curvas, pontuação e espaços (mudam entre impressões sem mudar a regra).
const clean = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[‘’“”'"]/g, '').replace(/[^\p{L}\p{N}+×x-]+/gu, ' ').trim()
function gameText(d) {
  if (d.category !== 'Pokemon') return null
  const abilities = (d.abilities ?? []).map(a => [clean(a.name), clean(a.effect)])
  const attacks = (d.attacks ?? []).map(a => [clean(a.name), [...(a.cost ?? [])].sort().join(','), clean(a.damage), clean(a.effect)])
  return JSON.stringify([d.hp ?? null, abilities, attacks])
}

// Campo `legal` da impressão: { standard, expanded, name (em inglês), category, gameText } ou null (desconhecida)
export function getCardLegality(cardId) {
  if (typeof cardId !== 'string' || !CARD_ID.test(cardId)) return Promise.resolve(null)
  return cached(legalities, cardId, async () => {
    const d = await get(`/en/cards/${encodeURIComponent(cardId)}`, 2, true)
    // Sem o campo `legal`, não dá para dizer: "não verificada" (null), não "ilegal"
    if (d?.id !== cardId || typeof d.legal !== 'object' || d.legal === null) return null
    return {
      standard: d.legal.standard === true, expanded: d.legal.expanded === true,
      name: typeof d.name === 'string' ? d.name : null, category: d.category ?? null,
      hp: Number.isInteger(d.hp) ? d.hp : null, gameText: gameText(d),
    }
  })
}

// Outra impressão legal no formato com o mesmo nome (em inglês): id ou null.
// Pokémon (gameText) precisa também do mesmo HP, habilidades e ataques (regra oficial das reimpressões).
// hp (Pokémon) já filtra na busca, para conferir menos candidatas.
export function findLegalReprint(name, format, text = null, hp = null) {
  if (typeof name !== 'string' || !name.trim() || !['standard', 'expanded'].includes(format)) return Promise.resolve(null)
  return cached(legalReprints, `${format}|${name}|${hp ?? ''}|${text ?? ''}`, async () => {
    const hpFilter = text && Number.isInteger(hp) ? `&hp=eq:${hp}` : ''
    const list = await get(`/en/cards?name=eq:${encodeURIComponent(name)}&legal.${format}=true${hpFilter}`, 2, true)
    const ids = (Array.isArray(list) ? list : []).map(c => c?.id).filter(id => typeof id === 'string' && CARD_ID.test(id))
    if (!text) return ids[0] ?? null
    for (const id of ids.slice(0, MAX_REPRINT_CANDIDATES)) {
      const info = await getCardLegality(id)
      if (info?.[format] && info.gameText === text) return id
    }
    return null
  })
}

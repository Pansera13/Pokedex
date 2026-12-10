// Base de cartas TCGdex (gratuita, sem chave): https://tcgdex.dev
const API = 'https://api.tcgdex.net/v2'

const stripZeros = n => String(n ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase()

// Tenta de novo em falhas de rede passageiras (celular voltando do segundo plano, troca de Wi-Fi/4G)
async function get(path, retries = 2) {
  try {
    const res = await fetch(`${API}${path}`)
    if (res.ok) return res.json()
    if (res.status < 500 && res.status !== 429) return null
  } catch (err) {
    if (retries === 0) throw err
  }
  if (retries === 0) return null
  await new Promise(r => setTimeout(r, 600))
  return get(path, retries - 1)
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

// Cartas cujo nome contém o texto (em português ou inglês)
export async function findCardsByName(name) {
  const q = encodeURIComponent(name.trim())
  const [ptSets, enSets, ptCards, enCards] = await Promise.all([
    getSets('pt'), getSets('en'), get(`/pt/cards?name=${q}`), get(`/en/cards?name=${q}`),
  ])
  const results = mergeLanguages({ pt: ptCards ?? [], en: enCards ?? [] }, ptSets, enSets)

  // Nomes que mudam na tradução (ex: Juiz → Judge): busca o nome em inglês carta a carta, se forem poucas
  const missing = results.filter(c => !c.englishName)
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
  return {
    pokemonId: info?.dexId?.[0] ?? english?.dexId?.[0] ?? null,
    image_url: card.image ? `${card.image}/high.webp` : null,
    collection: info?.set?.name ?? card.setName,
    rarity: mapRarity(english?.rarity ?? info?.rarity),
    language: LANG_MAP[card.lang] ?? 'OTHER',
    // Usados pelos decks: separar Pokémon/Treinador/Energia e escolher a capa
    name: info?.name ?? card.name ?? null,
    category: english?.category ?? info?.category ?? null, // Pokemon | Trainer | Energy
    energyType: english?.energyType ?? info?.energyType ?? null, // Basic | Special
    hp: Number(info?.hp ?? english?.hp) || null,
    tcgdexId: card.id,
    localId: card.localId,
    setName: info?.set?.name ?? card.setName ?? null,
    notes: `${card.localId}/${card.total ?? '?'}`,
  }
}

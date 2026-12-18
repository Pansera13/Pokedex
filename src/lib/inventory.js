import { supabase } from './supabase'
import { EXCESSO, INTERNAL_LABELS, isInternalName } from './ficharios'
import { missingView, ownerPage } from './physicalCard'
import { tcgdexRefOf, safeQuantity, getCardPrices, getRates, unitValue } from './prices'
import { pokemonNameById, pokemonIdFromName } from './pokemonNames'
import { splitTcgdexId } from './sets'
import { setCodeOf, getEnglishCard, getCardName } from './tcgdex'
import { formatPtcglList } from './ptcgl'
import { runQueue } from './deckImport'
import { LANGUAGES, RARITIES } from './cardLabels'

// Inventário para exportar (CSV e página de impressão/PDF). Só do dono:
// as views privadas trazem preço pago e data da compra, que nunca aparecem para visitantes.
// Linha: { where, name, collection, number, language, rarity, condition, grading, quantity,
//          tcgdex_id, image_url, manual_value_brl, paid, paidAt, value (unitário em R$ ou null), category }

const PAGE = 1000
const labelOf = (list, value) => list.find(o => o.value === value)?.label ?? value ?? ''
const binderName = name => (isInternalName(name) ? (INTERNAL_LABELS[name] ?? 'Fichário') : name)
const gradingOf = c => (c.grading_company ? `${c.grading_company} ${String(c.grade ?? '').replace('.', ',')}`.trim() : '')
const numberOf = (ref, notes) => splitTcgdexId(ref)?.localId ?? String(notes ?? '').match(/\b\d+\s*\/\s*\d+\b/)?.[0] ?? ''

// Nome pelo Pokémon ou pela observação; null quando não dá para saber (preenchido depois pela TCGdex em fillNames)
function nameOf(pokemonId, notes) {
  const id = pokemonId ?? pokemonIdFromName(notes)
  return pokemonNameById.get(id) ?? (String(notes ?? '').split('·')[0].trim() || null)
}

// Espaços sem Pokémon nem observação (ex.: Excesso cadastrado em lote): nome da carta na TCGdex pelo id; senão a coleção
async function fillNames(rows) {
  const ids = [...new Set(rows.filter(r => !r.name && r.tcgdex_id).map(r => r.tcgdex_id))]
  const names = new Map()
  await runQueue(ids, async id => { names.set(id, await getCardName(id).catch(() => null)) })
  return rows.map(r => (r.name ? r : { ...r, name: names.get(r.tcgdex_id) ?? (r.collection || 'Carta') }))
}

function baseRow(source, where) {
  const ref = tcgdexRefOf(source)
  return {
    where,
    collection: source.collection ?? '',
    number: numberOf(ref, source.notes),
    language: labelOf(LANGUAGES, source.language),
    rarity: labelOf(RARITIES, source.rarity),
    condition: source.condition ?? '',
    grading: gradingOf(source),
    tcgdex_id: ref,
    image_url: source.image_url ?? null,
    manual_value_brl: source.manual_value_brl ?? null,
    paid: source.purchase_price_brl ?? null,
    paidAt: source.purchase_date ?? null,
  }
}

async function readAll(table, columns, filter) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await filter(supabase.from(table).select(columns)).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// Folhas do dono com a compra de cada espaço (view privada; se ainda não existir, sem compra)
async function ownerPages(ficharioIds) {
  if (!ficharioIds.length) return []
  const read = (table, columns) => supabase.from(table).select(columns).in('fichario_id', ficharioIds).order('position', { ascending: true })
  const result = await read('my_physical_pages', 'id, fichario_id, position, slots, slot_purchases')
  if (!result.error) return result.data.map(ownerPage)
  if (!missingView(result.error)) throw result.error
  const plain = await read('folhas', 'id, fichario_id, position, slots')
  if (plain.error) throw plain.error
  return plain.data
}

function slotRows(binders, pages) {
  const names = new Map(binders.map(b => [b.id, b]))
  const order = new Map(binders.map((b, i) => [b.id, i]))
  const sorted = [...pages].sort((a, b) => (order.get(a.fichario_id) - order.get(b.fichario_id)) || (a.position - b.position))
  const pageNumber = new Map()
  const rows = []
  for (const page of sorted) {
    const n = (pageNumber.get(page.fichario_id) ?? 0) + 1
    pageNumber.set(page.fichario_id, n)
    const binder = names.get(page.fichario_id)
    ;(page.slots ?? []).forEach((sl, i) => {
      if (!sl || !(sl.image_url || sl.tcgdex_id || sl.collection)) return
      rows.push({
        ...baseRow(sl, `${binderName(binder?.name)} · folha ${n} · espaço ${i + 1}`),
        name: nameOf(sl.pokemon_id, sl.notes),
        quantity: binder?.name === EXCESSO ? safeQuantity(sl.quantity) : 1,
        category: null,
      })
    })
  }
  return rows
}

async function collectionRows(userId) {
  const [cards, bindersRes] = await Promise.all([
    readAll('my_physical_cards', 'id, pokemon_id, image_url, collection, language, rarity, notes, tcgdex_id, manual_value_brl, condition, grading_company, grade, purchase_price_brl, purchase_date', q => q.eq('user_id', userId)),
    supabase.from('ficharios').select('id, name').eq('user_id', userId).order('created_at', { ascending: true }),
  ])
  if (bindersRes.error) throw bindersRes.error
  const pokedex = cards
    .sort((a, b) => (a.pokemon_id ?? 0) - (b.pokemon_id ?? 0))
    .map(c => ({ ...baseRow(c, `Pokédex · nº ${c.pokemon_id ?? '?'}`), name: nameOf(c.pokemon_id, c.notes), quantity: 1, category: null }))
  const pages = await ownerPages(bindersRes.data.map(b => b.id))
  return [...pokedex, ...slotRows(bindersRes.data, pages)]
}

async function binderRows(ficharioId, userId) {
  const { data: binder, error } = await supabase.from('ficharios').select('id, name, user_id').eq('id', ficharioId).maybeSingle()
  if (error) throw error
  if (!binder || binder.user_id !== userId) throw new Error('Só o dono pode exportar este fichário.')
  return { title: binderName(binder.name), rows: slotRows([binder], await ownerPages([binder.id])) }
}

async function deckRows(deckId) {
  const [{ data: deck, error }, { data: cards, error: cardsError }] = await Promise.all([
    supabase.from('decks').select('id, name').eq('id', deckId).maybeSingle(),
    supabase.from('deck_cards').select('id, name, image_url, category, energy_type, rarity, language, set_name, local_id, tcgdex_id, quantity, created_at').eq('deck_id', deckId).order('created_at'),
  ])
  if (error || cardsError) throw error ?? cardsError
  if (!deck) throw new Error('Deck não encontrado.')
  const rows = cards.map(c => ({
    ...baseRow({ ...c, collection: c.set_name }, deck.name),
    name: c.name,
    number: c.local_id ?? numberOf(c.tcgdex_id),
    rarity: labelOf(RARITIES, c.rarity),
    quantity: safeQuantity(c.quantity),
    category: c.category,
  }))
  return { title: deck.name, rows, cards }
}

const PRICE_BATCH = 3000 // getCardPrices aceita até 3000 ids por chamada

// Preço de cada linha e de onde ele veio:
// 'manual' · 'mercado' · 'sem cotação ainda' (o preço ainda não foi consultado) · 'sem preço' (a TCGdex não tem)
async function withValues(rows) {
  const ids = [...new Set(rows.map(r => r.tcgdex_id).filter(Boolean))]
  const priceMap = new Map()
  for (let i = 0; i < ids.length; i += PRICE_BATCH) {
    for (const [id, row] of await getCardPrices(ids.slice(i, i + PRICE_BATCH))) priceMap.set(id, row)
  }
  const rates = await getRates()
  return rows.map(r => {
    const value = unitValue(r, priceMap, rates)
    const manual = r.manual_value_brl != null && r.manual_value_brl !== ''
    const valueSource = value != null ? (manual ? 'manual' : 'mercado') : r.tcgdex_id && !priceMap.has(r.tcgdex_id) ? 'sem cotação ainda' : 'sem preço'
    return { ...r, value, valueSource }
  })
}

// kind: 'colecao' | 'fichario' | 'deck' → { title, rows, total, semPreco, semCotacao }
export async function loadInventory(kind, id, userId) {
  let title = 'Minha coleção'
  let rows
  if (kind === 'colecao') rows = await collectionRows(userId)
  else if (kind === 'fichario') ({ title, rows } = await binderRows(id, userId))
  else if (kind === 'deck') ({ title, rows } = await deckRows(id))
  else throw new Error('Tipo de exportação desconhecido.')
  const valued = await withValues(await fillNames(rows))
  let total = 0
  let semPreco = 0
  let semCotacao = 0
  for (const r of valued) {
    if (r.value != null) total += r.value * r.quantity
    else if (r.valueSource === 'sem cotação ainda') semCotacao += r.quantity
    else semPreco += r.quantity
  }
  return { title, rows: valued, total, semPreco, semCotacao }
}

export const INVENTORY_COLUMNS = [
  { label: 'Onde', value: r => r.where },
  { label: 'Carta', value: r => r.name },
  { label: 'Coleção', value: r => r.collection },
  { label: 'Número', value: r => (r.number ? `nº ${r.number}` : '') }, // "nº" evita o Excel virar data ou tirar o zero
  { label: 'Idioma', value: r => r.language },
  { label: 'Raridade', value: r => r.rarity },
  { label: 'Estado', value: r => r.condition },
  { label: 'Gradeação', value: r => r.grading },
  { label: 'Quantidade', value: r => r.quantity },
  { label: 'Valor unitário (R$)', value: r => r.value, decimals: 2 },
  { label: 'Valor total (R$)', value: r => (r.value == null ? null : r.value * r.quantity), decimals: 2 },
  { label: 'Origem do valor', value: r => r.valueSource },
  { label: 'Preço pago por unidade (R$)', value: r => (r.paid == null ? null : Number(r.paid)), decimals: 2 },
  { label: 'Data da compra', value: r => (r.paidAt ? new Date(`${r.paidAt}T12:00:00`).toLocaleDateString('pt-BR') : '') },
  { label: 'ID TCGdex', value: r => r.tcgdex_id ?? '' },
]

// Deck no formato do Pokémon TCG Live: nome em inglês e sigla do set vêm da TCGdex (o PTCGL reconhece assim).
// → { text, incomplete } — incomplete = cartas que saíram sem sigla ou sem o nome em inglês (o PTCGL pode não reconhecer)
export async function deckAsPtcgl(deckId) {
  const { cards } = await deckRows(deckId)
  let incomplete = 0
  const entries = await runQueue(cards, async c => {
    const parts = splitTcgdexId(c.tcgdex_id)
    const [english, setCode] = parts
      ? await Promise.all([getEnglishCard(c.tcgdex_id).catch(() => null), setCodeOf(parts.setId).catch(() => null)])
      : [null, null]
    if (!english || !setCode) incomplete++
    return {
      quantity: safeQuantity(c.quantity),
      name: english?.name ?? c.name,
      setCode,
      number: parts?.localId ?? c.local_id ?? null,
      category: c.category ?? english?.category ?? null,
    }
  })
  return { text: formatPtcglList(entries), incomplete }
}

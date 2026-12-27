import { supabase } from './supabase.ts'
import { EXCESSO, INTERNAL_LABELS, isInternalName, slotsOf } from './ficharios.ts'
import { missingView, ownerPage } from './physicalCard.ts'
import type { SlotPurchases } from './physicalCard.ts'
import { tcgdexRefOf, safeQuantity, getCardPrices, getRates, unitValue } from './prices.ts'
import type { PriceMap } from './prices.ts'
import { pokemonNameById, pokemonIdFromName } from './pokemonNames.ts'
import { splitTcgdexId } from './sets.ts'
import { setCodeOf, getEnglishCard, getCardName } from './tcgdex.ts'
import { formatPtcglList } from './ptcgl.ts'
import { runQueue } from './deckImport.ts'
import { LANGUAGES, RARITIES } from './cardLabels.ts'
import type { Option } from './cardLabels.ts'
import type { CsvColumn } from './exportCsv.ts'
import type { SlotList } from '../types/binder.ts'
import type { Tables } from '../types/database.ts'

// Inventário para exportar (CSV e página de impressão/PDF). Só do dono:
// as views privadas trazem preço pago e data da compra, que nunca aparecem para visitantes.

export type InventoryKind = 'colecao' | 'fichario' | 'deck'
export type InventoryRow = {
  where: string
  name: string | null
  collection: string
  number: string
  language: string
  rarity: string
  condition: string
  grading: string
  quantity: number
  tcgdex_id: string | null
  image_url: string | null
  manual_value_brl: number | string | null
  paid: number | null
  paidAt: string | null // AAAA-MM-DD
  category: string | null
}
export type ValuedRow = InventoryRow & { value: number | null; valueSource: 'manual' | 'mercado' | 'sem cotação ainda' | 'sem preço' }

// Carta ou espaço com os campos que viram uma linha do inventário
type Source = {
  tcgdex_id?: string | null; image_url?: string | null; collection?: string | null; notes?: string | null
  language?: string | null; rarity?: string | null; condition?: string | null; grading_company?: string | null; grade?: number | null
  manual_value_brl?: number | string | null; purchase_price_brl?: number | null; purchase_date?: string | null
}
type PageRow = { id: string; fichario_id: string; position: number; slots: SlotList }
type DeckCardRow = Pick<Tables<'deck_cards'>, 'id' | 'name' | 'image_url' | 'category' | 'energy_type' | 'rarity' | 'language' | 'set_name' | 'local_id' | 'tcgdex_id' | 'quantity' | 'created_at'>

const PAGE = 1000
const labelOf = (list: Option[], value: string | null | undefined) => list.find(o => o.value === value)?.label ?? value ?? ''
const binderName = (name: string | null | undefined) => (isInternalName(name) ? (INTERNAL_LABELS[name as string] ?? 'Fichário') : name ?? '')
const gradingOf = (c: Source) => (c.grading_company ? `${c.grading_company} ${String(c.grade ?? '').replace('.', ',')}`.trim() : '')
const numberOf = (ref: string | null | undefined, notes?: string | null) =>
  splitTcgdexId(ref)?.localId ?? String(notes ?? '').match(/\b\d+\s*\/\s*\d+\b/)?.[0] ?? ''

// Nome pelo Pokémon ou pela observação; null quando não dá para saber (preenchido depois pela TCGdex em fillNames)
function nameOf(pokemonId: number | null | undefined, notes: string | null | undefined): string | null {
  const id = pokemonId ?? pokemonIdFromName(notes)
  return (id ? pokemonNameById.get(id) : undefined) ?? (String(notes ?? '').split('·')[0].trim() || null)
}

// Espaços sem Pokémon nem observação (ex.: Excesso cadastrado em lote): nome da carta na TCGdex pelo id; senão a coleção
async function fillNames(rows: InventoryRow[]): Promise<InventoryRow[]> {
  const ids = [...new Set(rows.filter(r => !r.name && r.tcgdex_id).map(r => r.tcgdex_id as string))]
  const names = new Map<string, string | null>()
  await runQueue(ids, async id => { names.set(id, await getCardName(id).catch(() => null)) })
  return rows.map(r => (r.name ? r : { ...r, name: (r.tcgdex_id ? names.get(r.tcgdex_id) : null) ?? (r.collection || 'Carta') }))
}

function baseRow(source: Source, where: string) {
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

const CARD_COLUMNS = 'id, pokemon_id, image_url, collection, language, rarity, notes, tcgdex_id, manual_value_brl, condition, grading_company, grade, purchase_price_brl, purchase_date'

// Cartas da Pokédex do dono (view privada), de PAGE em PAGE
async function readOwnerCards(userId: string) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('my_physical_cards').select(CARD_COLUMNS).eq('user_id', userId).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// Folhas do dono com a compra de cada espaço (view privada; se ainda não existir, sem compra)
async function ownerPages(ficharioIds: string[]): Promise<PageRow[]> {
  if (!ficharioIds.length) return []
  const result = await supabase.from('my_physical_pages').select('id, fichario_id, position, slots, slot_purchases')
    .in('fichario_id', ficharioIds).order('position', { ascending: true })
  if (!result.error) {
    return result.data.map(row => ownerPage({
      id: row.id as string, fichario_id: row.fichario_id as string, position: row.position as number,
      slots: slotsOf(row.slots), slot_purchases: row.slot_purchases as SlotPurchases | null,
    }))
  }
  if (!missingView(result.error)) throw result.error
  const plain = await supabase.from('folhas').select('id, fichario_id, position, slots')
    .in('fichario_id', ficharioIds).order('position', { ascending: true })
  if (plain.error) throw plain.error
  return plain.data.map(row => ({ ...row, slots: slotsOf(row.slots) }))
}

function slotRows(binders: { id: string; name: string }[], pages: PageRow[]): InventoryRow[] {
  const names = new Map(binders.map(b => [b.id, b]))
  const order = new Map(binders.map((b, i) => [b.id, i]))
  const sorted = [...pages].sort((a, b) => ((order.get(a.fichario_id) ?? 0) - (order.get(b.fichario_id) ?? 0)) || (a.position - b.position))
  const pageNumber = new Map<string, number>()
  const rows: InventoryRow[] = []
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

async function collectionRows(userId: string): Promise<InventoryRow[]> {
  const [cards, bindersRes] = await Promise.all([
    readOwnerCards(userId),
    supabase.from('ficharios').select('id, name').eq('user_id', userId).order('created_at', { ascending: true }),
  ])
  if (bindersRes.error) throw bindersRes.error
  const pokedex = cards
    .sort((a, b) => (a.pokemon_id ?? 0) - (b.pokemon_id ?? 0))
    .map(c => ({ ...baseRow(c, `Pokédex · nº ${c.pokemon_id ?? '?'}`), name: nameOf(c.pokemon_id, c.notes), quantity: 1, category: null }))
  const pages = await ownerPages(bindersRes.data.map(b => b.id))
  return [...pokedex, ...slotRows(bindersRes.data, pages)]
}

async function binderRows(ficharioId: string, userId: string): Promise<{ title: string; rows: InventoryRow[] }> {
  const { data: binder, error } = await supabase.from('ficharios').select('id, name, user_id').eq('id', ficharioId).maybeSingle()
  if (error) throw error
  if (!binder || binder.user_id !== userId) throw new Error('Só o dono pode exportar este fichário.')
  return { title: binderName(binder.name), rows: slotRows([binder], await ownerPages([binder.id])) }
}

async function deckRows(deckId: string): Promise<{ title: string; rows: InventoryRow[]; cards: DeckCardRow[] }> {
  const [{ data: deck, error }, { data: cards, error: cardsError }] = await Promise.all([
    supabase.from('decks').select('id, name').eq('id', deckId).maybeSingle(),
    supabase.from('deck_cards').select('id, name, image_url, category, energy_type, rarity, language, set_name, local_id, tcgdex_id, quantity, created_at').eq('deck_id', deckId).order('created_at'),
  ])
  if (error || cardsError) throw error ?? cardsError
  if (!deck) throw new Error('Deck não encontrado.')
  const rows = (cards ?? []).map(c => ({
    ...baseRow({ ...c, collection: c.set_name }, deck.name),
    name: c.name,
    number: c.local_id ?? numberOf(c.tcgdex_id),
    rarity: labelOf(RARITIES, c.rarity),
    quantity: safeQuantity(c.quantity),
    category: c.category,
  }))
  return { title: deck.name, rows, cards: cards ?? [] }
}

const PRICE_BATCH = 3000 // getCardPrices aceita até 3000 ids por chamada

// Preço de cada linha e de onde ele veio:
// 'manual' · 'mercado' · 'sem cotação ainda' (o preço ainda não foi consultado) · 'sem preço' (a TCGdex não tem)
async function withValues(rows: InventoryRow[]): Promise<ValuedRow[]> {
  const ids = [...new Set(rows.map(r => r.tcgdex_id).filter((id): id is string => !!id))]
  const priceMap: PriceMap = new Map()
  for (let i = 0; i < ids.length; i += PRICE_BATCH) {
    for (const [id, row] of await getCardPrices(ids.slice(i, i + PRICE_BATCH))) priceMap.set(id, row)
  }
  const rates = await getRates()
  return rows.map(r => {
    const value = unitValue(r, priceMap, rates)
    const manual = r.manual_value_brl != null && r.manual_value_brl !== ''
    const valueSource: ValuedRow['valueSource'] = value != null ? (manual ? 'manual' : 'mercado') : r.tcgdex_id && !priceMap.has(r.tcgdex_id) ? 'sem cotação ainda' : 'sem preço'
    return { ...r, value, valueSource }
  })
}

export type Inventory = { title: string; rows: ValuedRow[]; total: number; semPreco: number; semCotacao: number }

export async function loadInventory(kind: InventoryKind, id: string | undefined, userId: string): Promise<Inventory> {
  let title = 'Minha coleção'
  let rows: InventoryRow[]
  if (kind === 'colecao') rows = await collectionRows(userId)
  else if (kind === 'fichario') ({ title, rows } = await binderRows(id as string, userId))
  else if (kind === 'deck') ({ title, rows } = await deckRows(id as string))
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

export const INVENTORY_COLUMNS: CsvColumn<ValuedRow>[] = [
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
// incomplete = cartas que saíram sem sigla ou sem o nome em inglês (o PTCGL pode não reconhecer)
export async function deckAsPtcgl(deckId: string): Promise<{ text: string; incomplete: number }> {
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

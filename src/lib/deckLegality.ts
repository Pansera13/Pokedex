// Legalidade do deck em Standard e Expanded (sem acesso ao banco; testado em tests/deckLegality.test.ts).
// legalityByRef: Map tcgdex_id → { standard, expanded, reprint: { standard, expanded } } | null (TCGdex não respondeu)
//   reprint[formato] = id de outra impressão legal com o mesmo nome (Pokémon: e o mesmo HP, habilidades e ataques)
// Energia básica é sempre legal.

export const FORMATS = ['standard', 'expanded'] as const
export type Format = (typeof FORMATS)[number]
export const FORMAT_LABELS: Record<Format, string> = { standard: 'Standard', expanded: 'Expanded' }

// null em um formato = a busca falhou só nele
export type CardLegality = Partial<Record<Format, boolean | null>> & { reprint?: Partial<Record<Format, string | null>> }
export type LegalityCard = { id: string; tcgdex_id?: string | null; category?: string | null; energy_type?: string | null }
export type FormatResult = {
  status: 'legal' | 'illegal' | 'unknown'
  illegal: string[]
  unknown: string[]
  viaReprint: { id: string; reprintId: string }[]
}

const isBasicEnergy = (c: LegalityCard) => c.category === 'Energy' && c.energy_type !== 'Special'

function checkFormat(cards: LegalityCard[], legalityByRef: Map<string, CardLegality | null>, format: Format): FormatResult {
  const illegal: string[] = []
  const unknown: string[] = []
  const viaReprint: FormatResult['viaReprint'] = []
  for (const c of cards) {
    if (isBasicEnergy(c)) continue
    const info = c.tcgdex_id ? legalityByRef.get(c.tcgdex_id) : null
    if (!info) { unknown.push(c.id); continue }
    if (info[format] === true) continue
    if (info[format] == null) { unknown.push(c.id); continue } // a busca falhou só neste formato
    const reprintId = info.reprint?.[format]
    if (reprintId) viaReprint.push({ id: c.id, reprintId })
    else illegal.push(c.id)
  }
  const status = illegal.length ? 'illegal' : unknown.length || !cards.length ? 'unknown' : 'legal'
  return { status, illegal, unknown, viaReprint }
}

export function deckFormats(cards: LegalityCard[], legalityByRef: Map<string, CardLegality | null>): Record<Format, FormatResult> {
  return { standard: checkFormat(cards, legalityByRef, 'standard'), expanded: checkFormat(cards, legalityByRef, 'expanded') }
}

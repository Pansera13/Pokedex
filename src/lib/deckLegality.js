// Legalidade do deck em Standard e Expanded (sem acesso ao banco; testado em tests/deckLegality.test.js).
// legalityByRef: Map tcgdex_id → { standard, expanded, reprint: { standard, expanded } } | null (TCGdex não respondeu)
//   reprint[formato] = id de outra impressão legal com o mesmo nome (Pokémon: e o mesmo HP, habilidades e ataques)
// → { standard: Formato, expanded: Formato }
//   Formato = { status: 'legal' | 'illegal' | 'unknown', illegal: [ids], unknown: [ids], viaReprint: [{ id, reprintId }] }
//   Energia básica é sempre legal.

export const FORMATS = ['standard', 'expanded']
export const FORMAT_LABELS = { standard: 'Standard', expanded: 'Expanded' }

const isBasicEnergy = c => c.category === 'Energy' && c.energy_type !== 'Special'

function checkFormat(cards, legalityByRef, format) {
  const illegal = []
  const unknown = []
  const viaReprint = []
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

export function deckFormats(cards, legalityByRef) {
  return Object.fromEntries(FORMATS.map(f => [f, checkFormat(cards, legalityByRef, f)]))
}

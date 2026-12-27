// Tipos do JSON de folhas.slots (tabela folhas) e das cartas usadas nas regras do fichário.

// Espaço guardado por um modelo (fichário a partir de modelo). Pokédex: pokemon_id; set: tcgdex_id.
export type Reservation = {
  pokemon_id?: number
  tcgdex_id?: string
  name: string
  number: string
  total?: number | null
  image_url?: string | null
}

// Um espaço da folha. null na lista de slots = parte coberta por um espaço mesclado.
// O JSON vem do banco e espaços antigos podem não ter todos os campos: só `occupied` é garantido.
export type Slot = {
  occupied: boolean
  colspan?: number
  rowspan?: number
  image_url?: string | null
  collection?: string | null
  language?: string | null
  rarity?: string | null
  notes?: string | null
  tcgdex_id?: string | null
  pokemon_id?: number | null
  condition?: string | null // carta física (lib/physicalCard.ts)
  grading_company?: string | null
  grade?: number | null
  manual_value_brl?: number | null
  quantity?: number // só no Excesso (×N)
  added_at?: string // ISO 8601
  reserved?: Reservation
  purchase_price_brl?: number | null // só na visão do dono (my_physical_pages)
  purchase_date?: string | null
  name?: string // Pokédex compartilhada
  placeholder?: boolean // Pokédex compartilhada: imagem de reserva, sem carta
}

export type SlotList = (Slot | null)[]

export type Page = {
  id: string | null
  position: number
  slots: SlotList
}

// Carta como vem do scanner/TCGdex (camelCase), usada para preencher um espaço
export type ScannedCard = {
  tcgdexId?: string | null
  name?: string | null
  localId?: string | null
  total?: number | string | null
  pokemonId?: number | null
  collection?: string | null
  setName?: string | null
  language?: string | null
  rarity?: string | null
  image_url?: string | null
}

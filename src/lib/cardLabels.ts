export type Option = { value: string; label: string }

// Opções de idioma e raridade das cartas (formulários, fichários e estatísticas)
export const LANGUAGES: Option[] = [
  { value: 'JA', label: 'Japonês' },
  { value: 'PT_BR', label: 'PT-BR' },
  { value: 'KO', label: 'Coreano' },
  { value: 'EN', label: 'Inglês' },
  { value: 'OTHER', label: 'Outro' },
]

export const RARITIES: Option[] = [
  { value: 'COMMON', label: 'Comum' },
  { value: 'UNCOMMON', label: 'Incomum' },
  { value: 'RARE', label: 'Rara' },
  { value: 'HOLO_RARE', label: 'Rara Holo' },
  { value: 'ULTRA_RARE', label: 'Ultra Rara' },
  { value: 'SECRET_RARE', label: 'Rara Secreta' },
]

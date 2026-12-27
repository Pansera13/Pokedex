import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.ts'

const supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY

// Cliente tipado: as consultas conhecem as colunas de cada tabela (src/types/database.ts)
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)

export const PLACEHOLDER_URL = (pokemonId: number): string =>
  `${supabaseUrl}/storage/v1/object/public/placeholder-cards/v2/${pokemonId}.png`

export const CARD_IMAGE_URL = (path: string): string =>
  `${supabaseUrl}/storage/v1/object/public/card-images/${path}`

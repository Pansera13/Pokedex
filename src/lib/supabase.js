import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export const PLACEHOLDER_URL = (pokemonId) =>
  `${supabaseUrl}/storage/v1/object/public/placeholder-cards/v2/${pokemonId}.png`

export const CARD_IMAGE_URL = (path) =>
  `${supabaseUrl}/storage/v1/object/public/card-images/${path}`

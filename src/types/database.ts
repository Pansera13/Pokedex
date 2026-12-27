// Tipos do banco (Supabase, schema public). Gerados pelo `generate_typescript_types` do projeto e
// condensados: Insert/Update saem do Row. Ao mudar o schema (docs/sql), atualize aqui também.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

// Insert: colunas com padrão no banco ficam opcionais
type Table<Row, Optional extends keyof Row = never, Rel extends unknown[] = []> = {
  Row: Row
  Insert: Omit<Row, Optional> & Partial<Pick<Row, Optional>>
  Update: Partial<Row>
  Relationships: Rel
}
type Rel<Fk extends string, Col extends string, To extends string> = {
  foreignKeyName: Fk
  columns: [Col]
  isOneToOne: false
  referencedRelation: To
  referencedColumns: ['id']
}

type CardRow = {
  collection: string | null
  condition: string | null
  created_at: string
  grade: number | null
  grading_company: string | null
  id: string
  image_url: string | null
  is_featured: boolean
  language: string | null
  manual_value_brl: number | null
  notes: string | null
  pokemon_id: number
  purchase_date: string | null
  purchase_price_brl: number | null
  rarity: string | null
  tcgdex_id: string | null
  updated_at: string
  user_id: string
}
type Nullable<T> = { [K in keyof T]: T[K] | null }

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' }
  public: {
    Tables: {
      card_prices: Table<{ eur_trend: number | null; tcgdex_id: string; updated_at: string; usd_market: number | null }, 'eur_trend' | 'updated_at' | 'usd_market'>
      cards: Table<CardRow, Exclude<keyof CardRow, 'pokemon_id'>>
      comments: Table<{ body: string; created_at: string; id: string; target_id: string; target_type: string; user_id: string }, 'created_at' | 'id' | 'user_id'>
      deck_card_sources: Table<
        { card_ref: string; deck_id: string; loose_quantity: number; overrides: NonNullable<Json>; user_id: string },
        'loose_quantity' | 'overrides' | 'user_id',
        [Rel<'deck_card_sources_deck_id_fkey', 'deck_id', 'decks'>]
      >
      deck_cards: Table<
        {
          category: string | null; created_at: string; deck_id: string; energy_type: string | null; hp: number | null; id: string
          image_url: string | null; language: string | null; local_id: string | null; name: string; quantity: number
          rarity: string | null; set_name: string | null; tcgdex_id: string | null
        },
        'category' | 'created_at' | 'energy_type' | 'hp' | 'id' | 'image_url' | 'language' | 'local_id' | 'quantity' | 'rarity' | 'set_name' | 'tcgdex_id',
        [Rel<'deck_cards_deck_id_fkey', 'deck_id', 'decks'>]
      >
      decks: Table<
        { cover_card_id: string | null; cover_image_url: string | null; created_at: string; id: string; is_public: boolean; name: string; user_id: string },
        'cover_card_id' | 'cover_image_url' | 'created_at' | 'id' | 'is_public' | 'user_id'
      >
      ficharios: Table<
        { cols: number; created_at: string; id: string; is_public: boolean; name: string; rows: number; user_id: string },
        'cols' | 'created_at' | 'id' | 'is_public' | 'rows' | 'user_id',
        [Rel<'ficharios_user_profile_fkey', 'user_id', 'profiles'>]
      >
      folhas: Table<
        { created_at: string; fichario_id: string; id: string; position: number; slot_purchases: NonNullable<Json>; slots: NonNullable<Json> },
        'created_at' | 'id' | 'slot_purchases' | 'slots',
        [Rel<'folhas_fichario_id_fkey', 'fichario_id', 'ficharios'>]
      >
      likes: Table<{ created_at: string; id: string; target_id: string; target_type: string; user_id: string }, 'created_at' | 'id' | 'user_id'>
      profile_settings: Table<{ id: string; is_public: boolean; updated_at: string }, 'id' | 'is_public' | 'updated_at'>
      profiles: Table<{ avatar_url: string | null; created_at: string; display_name: string; id: string }, 'avatar_url' | 'created_at'>
      trades: Table<
        {
          created_at: string; id: string; message: string | null; offer: NonNullable<Json>; proposer_confirmed: boolean; proposer_id: string
          receiver_confirmed: boolean; receiver_id: string; request: NonNullable<Json>; seen_by_receiver: boolean; status: string; updated_at: string
        },
        'created_at' | 'id' | 'message' | 'offer' | 'proposer_confirmed' | 'proposer_id' | 'receiver_confirmed' | 'request' | 'seen_by_receiver' | 'status' | 'updated_at'
      >
      wishlist: Table<
        {
          collection: string | null; created_at: string; id: string; image_url: string | null; name: string; note: string | null
          obtained_at: string | null; rarity: string | null; tcgdex_id: string; user_id: string
        },
        'collection' | 'created_at' | 'id' | 'image_url' | 'note' | 'obtained_at' | 'rarity' | 'user_id'
      >
      wishlist_settings: Table<{ id: string; is_public: boolean }, 'id' | 'is_public'>
    }
    Views: {
      my_physical_cards: { Row: Nullable<Omit<CardRow, 'updated_at'>>; Relationships: [] }
      my_physical_pages: {
        Row: { fichario_id: string | null; id: string | null; position: number | null; slot_purchases: Json | null; slots: Json | null }
        Relationships: [Rel<'folhas_fichario_id_fkey', 'fichario_id', 'ficharios'>]
      }
    }
    Functions: {
      cancel_trade: { Args: { p_id: string }; Returns: string }
      confirm_trade: { Args: { p_id: string }; Returns: string }
      mark_trades_seen: { Args: Record<PropertyKey, never>; Returns: undefined }
      respond_trade: { Args: { p_accept: boolean; p_id: string }; Returns: string }
      shared_pokedex: { Args: { p_fichario_id: string }; Returns: Json }
      social_target_is_mine: { Args: { p_id: string; p_type: string }; Returns: boolean }
      social_target_is_public: { Args: { p_id: string; p_type: string }; Returns: boolean }
      trade_check_cards: { Args: { p_cards: Json; p_owner: string; p_public: boolean }; Returns: Json }
      trade_mark_wishlist: { Args: { p_cards: Json; p_user: string }; Returns: undefined }
      trade_take_cards: { Args: { p_cards: Json; p_user: string }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']

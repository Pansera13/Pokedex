# Dados (Supabase)

Mapa parcial. Os scripts [physical_cards.sql](../sql/physical_cards.sql) e [deck_card_sources.sql](../sql/deck_card_sources.sql) já foram aplicados em produção.

## Tabelas
```
profiles   id (= auth.users.id), display_name, avatar_url
cards      id, user_id, pokemon_id, image_url, collection, language, rarity, notes, is_featured,
           tcgdex_id, manual_value_brl (numeric ≥ 0, R$)
           após physical_cards.sql: condition, grading_company, grade, purchase_price_brl, purchase_date
card_prices tcgdex_id (pk), eur_trend, usd_market, updated_at  — cache compartilhado de preços (24 h)
ficharios  id, user_id, name, is_public, cols, rows, created_at
folhas     id, fichario_id → ficharios.id, position, slots (jsonb), slot_purchases (após physical_cards.sql)
likes      id, user_id, target_type ('fichario'|'deck'), target_id, created_at — unique (user_id, target_type, target_id)
comments   id, user_id, target_type, target_id, body (1–500), created_at
trades     id, proposer_id, receiver_id, offer/request (jsonb de cartas), message, status (pending|accepted|declined|cancelled|completed),
           proposer_confirmed, receiver_confirmed, seen_by_receiver — mudanças só por funções security definer
wishlist   id, user_id, tcgdex_id, name, image_url, collection, rarity, note, obtained_at, created_at
           unique (user_id, tcgdex_id)
wishlist_settings id (= user_id), is_public — lista pública: anon lê wishlist via exists(is_public)
```

## folhas.slots (jsonb, array de cols*rows)

Após [physical_cards.sql](../sql/physical_cards.sql), cada espaço pode ter `condition`, `grading_company` e `grade`. Preço por cópia e data ficam em `slot_purchases`, por índice de espaço a partir de zero. As views `my_physical_cards` e `my_physical_pages` filtram pelo dono. Consultas públicas devem listar apenas as colunas permitidas. Atualizar o cliente antes de aplicar a migração.
```
{ occupied, colspan, rowspan, image_url, collection, language, rarity, notes, quantity?, pokemon_id?,
  tcgdex_id?, manual_value_brl? }
quantity (1–99) e pokemon_id só são usados no Excesso (__excesso__); ausente = 1 / sem Pokémon
null = célula coberta por um espaço mesclado (o mestre fica no canto superior esquerdo)
```

## Regras de negócio
- A galeria prefere a carta destacada entre as que correspondem aos filtros.
- Fichários com nome iniciado em `__` são internos e ficam fora da lista: `__pokedex_extra__` e `__excesso__`
  (um de cada por usuário, índices únicos parciais; criados por getOrCreateInternal). O Excesso público aparece no Explorar.
- cols/rows do fichário são fixos depois de criado; folhas novas usam makeSlots(cols, rows).
- Fichário privado só abre para o dono; público abre sem login em /ficharios/:id
  (policies `ficharios_select_public_anon` e `folhas_select_public_anon`, só leitura para `anon`).
- Trocar visibilidade: hooks/useFicharioVisibility.ts. Excluir: lib/ficharios.ts `deleteFichario`
  (apaga o fichário, folhas saem por ON DELETE CASCADE, imagens de slot-images só depois).
- Valor de carta (lib/prices.ts): `manual_value_brl` tem prioridade; senão preço de mercado da TCGdex
  (Cardmarket trend em € ou TCGPlayer market em US$) convertido para R$. `card_prices`: select para todos,
  gravação feita pela Edge Function card-prices (supabase/functions/card-prices); tirar insert/update dos usuários: docs/sql/card_prices_server_only.sql. Checks de faixa/formato e trigger card_prices_guard (updated_at do servidor, 1 regravação a cada ~23 h): docs/sql/harden_card_prices.sql.
- "Explorar" faz join `profiles!inner(display_name)` em fichários públicos.

## Storage
```
card-images        imagens de cartas da Pokédex (públicas)
slot-images        <userId>/<ficharioId>/<folhaId>/<slotIdx>.<ext> (públicas)
avatars            privadas, URL assinada de 7 dias
placeholder-cards  v2/<pokemonId>.png, carta genérica quando não há foto
```

## Disponibilidade por deck

`decks` identifica o deck e `deck_cards.quantity` guarda a quantidade solicitada. `deck_card_sources` guarda preferências privadas por `user_id`, `deck_id` e `card_ref` (ID TCGdex ou `local:<deck_card_id>`). A exclusão do usuário ou deck remove os ajustes em cascata.

`loose_quantity` aceita inteiros de 0 a 9999. `overrides` associa `f:<id da folha>:<índice do espaço a partir de zero>` a verdadeiro ou falso. Sem ajuste, só o Excesso conta. A política `deck_sources_personal` exige usuário autenticado, registro próprio e deck acessível. Não inclua os ajustes nos dados públicos do deck.

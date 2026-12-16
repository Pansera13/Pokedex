begin;
create table public.deck_card_sources (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id uuid not null references public.decks(id) on delete cascade,
  card_ref text not null check (length(card_ref) between 1 and 64),
  loose_quantity integer not null default 0 check (loose_quantity between 0 and 9999),
  overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object' and pg_column_size(overrides) <= 65536),
  primary key (user_id, deck_id, card_ref)
);
create index deck_card_sources_deck_idx on public.deck_card_sources(deck_id);
alter table public.deck_card_sources enable row level security;
revoke all on public.deck_card_sources from public, anon, authenticated;
grant select, insert, update, delete on public.deck_card_sources to authenticated;

-- A consulta a decks também passa pela RLS de visibilidade do deck.
create policy deck_sources_personal on public.deck_card_sources for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.decks d where d.id = deck_card_sources.deck_id
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.decks d where d.id = deck_card_sources.deck_id
  ));
notify pgrst, 'reload schema';
commit;

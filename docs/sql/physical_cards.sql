-- Executar como proprietário das tabelas. As leituras públicas continuam sob RLS.
-- Atualizar o cliente antes da migração. SELECT * nas tabelas base deixa de ser público.
begin;
alter table public.cards
  add column condition text check (condition in ('NM','LP','MP','HP','DMG')),
  add column grading_company text check (grading_company in ('PSA','CGC','BGS')),
  add column grade numeric,
  add column purchase_price_brl numeric(12,2) check (purchase_price_brl >= 0),
  add column purchase_date date,
  add constraint cards_grade_check check (
    (grading_company is null and grade is null) or
    (grading_company is not null and grade is not null and grade between 1 and 10 and mod(grade, 0.5) = 0)
  );

-- Os slots ficam visíveis em fichários públicos. A compra usa o mesmo índice
-- numa coluna privada, gravada na mesma operação de atualização da folha.
alter table public.folhas
  add column slot_purchases jsonb not null default '{}'::jsonb
  check (jsonb_typeof(slot_purchases) = 'object');

-- Conservar as colunas públicas anteriores e limitar as novas colunas privadas.
-- Sem privilégios de tabela, cada leitura direta precisa listar as colunas.
revoke select on public.cards, public.folhas from public, anon, authenticated;
grant select (id, user_id, pokemon_id, image_url, collection, language, rarity,
  notes, is_featured, tcgdex_id, manual_value_brl, created_at, condition, grading_company, grade)
  on public.cards to anon, authenticated;
grant select (id, fichario_id, position, slots) on public.folhas to anon, authenticated;

-- Views somente de leitura com filtro explícito do dono. Não aceitar user_id do cliente.
create view public.my_physical_cards with (security_barrier = true) as
  select id, user_id, pokemon_id, image_url, collection, language, rarity,
    notes, is_featured, tcgdex_id, manual_value_brl, created_at, condition,
    grading_company, grade, purchase_price_brl, purchase_date
  from public.cards where user_id = (select auth.uid());

create view public.my_physical_pages with (security_barrier = true) as
  select p.id, p.fichario_id, p.position, p.slots, p.slot_purchases
  from public.folhas p join public.ficharios f on f.id = p.fichario_id
  where f.user_id = (select auth.uid());

revoke all on public.my_physical_cards, public.my_physical_pages from public, anon, authenticated;
grant select on public.my_physical_cards, public.my_physical_pages to authenticated;
notify pgrst, 'reload schema';
commit;

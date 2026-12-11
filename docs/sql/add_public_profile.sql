-- APLICADO em 2026-12-10 como migração `add_public_profile` (Supabase).
-- Perfil público (/u/:userId): opt-in por usuário, padrão privado.
-- Com o perfil público, visitantes (anon e logados) leem nome/foto e as cartas da Pokédex.
-- Fichários e decks continuam com a própria visibilidade.

create table public.profile_settings (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.profile_settings enable row level security;

create policy profile_settings_insert_own on public.profile_settings
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profile_settings_update_own on public.profile_settings
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy profile_settings_select_own_or_public on public.profile_settings
  for select to authenticated using ((select auth.uid()) = id or is_public);
create policy profile_settings_select_public_anon on public.profile_settings
  for select to anon using (is_public);

-- Só is_public pode ser alterado pelo dono
revoke update on public.profile_settings from authenticated;
grant update (is_public) on public.profile_settings to authenticated;

-- Nome e foto do perfil público para quem não está logado
create policy profiles_select_public_anon on public.profiles
  for select to anon
  using (exists (select 1 from public.profile_settings s where s.id = profiles.id and s.is_public));

-- Cartas da Pokédex de quem tem perfil público (só leitura)
create policy cards_select_public_profile on public.cards
  for select to anon, authenticated
  using (exists (select 1 from public.profile_settings s where s.id = cards.user_id and s.is_public));

-- Foto (bucket privado avatars) de quem tem perfil público, para gerar a URL assinada
create policy avatars_select_public_profile on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'avatars'
    and exists (select 1 from public.profile_settings s where s.id::text = (storage.foldername(name))[1] and s.is_public)
  );

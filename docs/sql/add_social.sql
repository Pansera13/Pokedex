-- APLICADO pelo usuário em 2026-12-12 (projeto aymueopgbwossrtgizxc). Pode rodar de novo sem erro.
-- Curtidas e comentários em fichários e decks públicos (src/lib/social.js).

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('fichario', 'deck')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);
create index if not exists likes_target_idx on public.likes (target_type, target_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('fichario', 'deck')),
  target_id uuid not null,
  -- até 500 caracteres contando espaços, e pelo menos 1 que não seja espaço
  body text not null check (char_length(body) <= 500 and char_length(btrim(body)) >= 1),
  created_at timestamptz not null default now()
);
create index if not exists comments_target_idx on public.comments (target_type, target_id, created_at);
create index if not exists comments_user_created_idx on public.comments (user_id, created_at);

-- O alvo é público? (roda com as permissões de quem consulta)
create or replace function public.social_target_is_public(p_type text, p_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select case p_type
    when 'fichario' then exists (select 1 from public.ficharios f where f.id = p_id and f.is_public)
    when 'deck' then exists (select 1 from public.decks d where d.id = p_id and d.is_public)
    else false end
$$;

-- Quem consulta é o dono do alvo?
create or replace function public.social_target_is_mine(p_type text, p_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select case p_type
    when 'fichario' then exists (select 1 from public.ficharios f where f.id = p_id and f.user_id = (select auth.uid()))
    when 'deck' then exists (select 1 from public.decks d where d.id = p_id and d.user_id = (select auth.uid()))
    else false end
$$;
revoke execute on function public.social_target_is_public(text, uuid), public.social_target_is_mine(text, uuid) from public;
grant execute on function public.social_target_is_public(text, uuid), public.social_target_is_mine(text, uuid) to anon, authenticated;

alter table public.likes enable row level security;
alter table public.comments enable row level security;

drop policy if exists likes_select on public.likes;
drop policy if exists likes_insert_own on public.likes;
drop policy if exists likes_delete_own on public.likes;
create policy likes_select on public.likes for select to anon, authenticated
  using (user_id = (select auth.uid()) or public.social_target_is_public(target_type, target_id));
create policy likes_insert_own on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.social_target_is_public(target_type, target_id));
create policy likes_delete_own on public.likes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists comments_select on public.comments;
drop policy if exists comments_insert_own on public.comments;
drop policy if exists comments_delete_author_or_owner on public.comments;
-- O autor continua vendo (e podendo apagar) o próprio comentário mesmo se o alvo virar privado
create policy comments_select on public.comments for select to anon, authenticated
  using (user_id = (select auth.uid())
    or public.social_target_is_public(target_type, target_id)
    or public.social_target_is_mine(target_type, target_id));
create policy comments_insert_own on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and public.social_target_is_public(target_type, target_id));
create policy comments_delete_author_or_owner on public.comments for delete to authenticated
  using (user_id = (select auth.uid()) or public.social_target_is_mine(target_type, target_id));

revoke insert, update, delete, truncate, references, trigger on public.likes, public.comments from anon;
revoke update, truncate, references, trigger on public.likes, public.comments from authenticated;

-- Limite contra spam: no máximo 5 comentários por minuto por pessoa
create or replace function public.comments_rate_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.comments
      where user_id = new.user_id and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Muitos comentários seguidos. Aguarde um minuto.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit before insert on public.comments
  for each row execute function public.comments_rate_limit();

-- Fichário ou deck apagado: leva junto as curtidas e comentários
create or replace function public.social_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.likes where target_type = tg_argv[0] and target_id = old.id;
  delete from public.comments where target_type = tg_argv[0] and target_id = old.id;
  return old;
end;
$$;
revoke execute on function public.social_cleanup() from public, anon, authenticated;
drop trigger if exists ficharios_social_cleanup on public.ficharios;
drop trigger if exists decks_social_cleanup on public.decks;
create trigger ficharios_social_cleanup after delete on public.ficharios
  for each row execute function public.social_cleanup('fichario');
create trigger decks_social_cleanup after delete on public.decks
  for each row execute function public.social_cleanup('deck');

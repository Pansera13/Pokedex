-- A visibilidade da Pokédex é independente da visibilidade do perfil.
-- Um objeto por fichário evita o limite de 1000 linhas da API.
begin;
create function public.shared_pokedex(p_fichario_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce((
    select jsonb_object_agg(c.pokemon_id, c.image_url)
    from public.cards c
    where c.user_id = f.user_id and c.is_featured
      and c.pokemon_id between 1 and 1025
  ), '{}'::jsonb)
  from public.ficharios f
  where f.id = p_fichario_id
    and f.name = '__pokedex_extra__'
    and (f.is_public or f.user_id = auth.uid());
$$;
revoke all on function public.shared_pokedex(uuid) from public;
grant execute on function public.shared_pokedex(uuid) to anon, authenticated;
commit;

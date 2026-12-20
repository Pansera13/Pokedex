-- Aplicado em produção em 20/12/2026 (2 linhas inseridas). Não precisa reaplicar.
-- Contas criadas antes do gatilho on_auth_user_created (handle_new_user) ficaram sem linha em profiles.
-- Cria o perfil que falta com a mesma regra do gatilho; não altera perfis existentes.
insert into public.profiles (id, display_name)
select u.id, coalesce(nullif(trim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

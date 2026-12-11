-- PENDENTE: rodar no SQL Editor do Supabase (projeto aymueopgbwossrtgizxc).
-- Os preços agora são buscados e gravados só pela Edge Function card-prices
-- (supabase/functions/card-prices, com a chave de serviço). Isto tira dos usuários a permissão
-- de escrever no cache, fechando de vez o risco de alguém gravar preço falso.
-- O app já funciona sem estas permissões (só lê card_prices).

drop policy if exists card_prices_insert on public.card_prices;
drop policy if exists card_prices_update on public.card_prices;
revoke insert, update, delete, truncate on public.card_prices from anon, authenticated;

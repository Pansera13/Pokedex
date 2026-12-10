-- APLICADO pelo usuário em 2026-12-10 (conferido: 4 constraints + trigger card_prices_guard).
-- Achado HIGH do ecc:security-reviewer: qualquer usuário logado pode gravar preço falso no cache
-- compartilhado card_prices. Isto limita o estrago (faixa de valores, formato do id,
-- updated_at do servidor e no máximo uma regravação por carta a cada ~23 h).
-- Solução completa no futuro: Edge Function que busca a TCGdex no servidor.

alter table public.card_prices
  add constraint card_prices_id_format check (tcgdex_id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$' and tcgdex_id not like '%..%'),
  add constraint card_prices_eur_range check (eur_trend is null or (eur_trend > 0 and eur_trend <= 100000)),
  add constraint card_prices_usd_range check (usd_market is null or (usd_market > 0 and usd_market <= 100000));

alter table public.cards
  add constraint cards_manual_value_max check (manual_value_brl is null or manual_value_brl <= 100000);

-- updated_at sempre vem do servidor, e cada carta só pode ser regravada depois de ~23 h
create or replace function public.card_prices_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.updated_at > now() - interval '23 hours' then
    return null; -- ainda fresco: ignora a regravação sem erro
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists card_prices_guard on public.card_prices;
create trigger card_prices_guard
  before insert or update on public.card_prices
  for each row execute function public.card_prices_guard();

revoke execute on function public.card_prices_guard() from public, anon, authenticated;

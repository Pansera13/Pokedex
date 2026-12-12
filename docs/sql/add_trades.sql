-- PENDENTE: rodar no SQL Editor do Supabase (projeto aymueopgbwossrtgizxc). Pode rodar de novo sem erro.
-- Trocas entre usuários (src/lib/trades.js). Cada carta em offer/request:
--   { tcgdex_id, name, image_url, pokemon_id, language, quantity, folha_id, slot }  (folha_id + slot = espaço no Excesso de quem dá)
-- O banco confere cada carta na hora da proposta (trades_validate) e regrava os campos a partir do espaço do Excesso.

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  proposer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  offer jsonb not null default '[]' check (jsonb_typeof(offer) = 'array' and jsonb_array_length(offer) <= 20),
  request jsonb not null default '[]' check (jsonb_typeof(request) = 'array' and jsonb_array_length(request) <= 20),
  message text check (message is null or char_length(message) <= 300),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'completed')),
  proposer_confirmed boolean not null default false,
  receiver_confirmed boolean not null default false,
  seen_by_receiver boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (proposer_id <> receiver_id),
  check (jsonb_array_length(offer) + jsonb_array_length(request) > 0)
);
create index if not exists trades_receiver_idx on public.trades (receiver_id, status);
create index if not exists trades_proposer_idx on public.trades (proposer_id, status);
-- Tamanho máximo do JSON de cada lado
alter table public.trades drop constraint if exists trades_payload_size;
alter table public.trades add constraint trades_payload_size
  check (octet_length(offer::text) < 20000 and octet_length(request::text) < 20000);
-- Uma troca em andamento por par (quem propõe → quem recebe)
create unique index if not exists trades_one_open_per_pair on public.trades (proposer_id, receiver_id)
  where status in ('pending', 'accepted');

alter table public.trades enable row level security;
drop policy if exists trades_select_parties on public.trades;
drop policy if exists trades_insert_own on public.trades;
-- Só quem propôs e quem recebeu enxergam a troca
create policy trades_select_parties on public.trades for select to authenticated
  using ((select auth.uid()) in (proposer_id, receiver_id));
-- Proposta nova: sempre em meu nome, pendente e sem confirmações
create policy trades_insert_own on public.trades for insert to authenticated
  with check (proposer_id = (select auth.uid()) and status = 'pending'
    and not proposer_confirmed and not receiver_confirmed and not seen_by_receiver);
-- Sem UPDATE/DELETE direto: mudanças só pelas funções abaixo
revoke update, delete, truncate, references, trigger on public.trades from anon, authenticated;
revoke insert on public.trades from anon;

-- Limite contra spam: no máximo 10 propostas pendentes e 30 novas por dia, por pessoa
create or replace function public.trades_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('trades:' || new.proposer_id::text)); -- inserts simultâneos contam certo
  if (select count(*) from public.trades where proposer_id = new.proposer_id and status = 'pending') >= 10 then
    raise exception 'Você já tem 10 propostas pendentes. Espere as respostas antes de mandar mais.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.trades where proposer_id = new.proposer_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Limite de 30 propostas por dia atingido. Tente amanhã.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists trades_limit on public.trades;
create trigger trades_limit before insert on public.trades for each row execute function public.trades_limit();

-- Confere as cartas de um lado contra o Excesso do dono e devolve a lista regravada a partir dos espaços.
-- p_public: o Excesso precisa estar público (lado pedido ao outro)
create or replace function public.trade_check_cards(p_owner uuid, p_cards jsonb, p_public boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  card jsonb; v_slot jsonb; v_qty int; v_have int; m text[]; v_out jsonb := '[]'::jsonb;
begin
  for card in select value from jsonb_array_elements(p_cards) loop
    if jsonb_typeof(card) <> 'object'
       or coalesce(card->>'folha_id', '') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(card->>'slot', '') !~ '^[0-9]{1,4}$'
       or coalesce(card->>'quantity', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Carta inválida na proposta.' using errcode = 'P0001';
    end if;
    v_qty := (card->>'quantity')::int;
    v_slot := null;
    select fo.slots -> ((card->>'slot')::int) into v_slot
      from public.folhas fo join public.ficharios fi on fi.id = fo.fichario_id
     where fo.id = (card->>'folha_id')::uuid and fi.user_id = p_owner and fi.name = '__excesso__'
       and jsonb_typeof(fo.slots) = 'array' and (not p_public or fi.is_public);
    if v_slot is null or v_slot->>'image_url' is null or v_slot->>'image_url' is distinct from card->>'image_url' then
      raise exception 'Uma das cartas não está mais no Excesso. Atualize a página e tente de novo.' using errcode = 'P0001';
    end if;
    v_have := case when coalesce(v_slot->>'quantity', '') ~ '^[0-9]{1,2}$' then (v_slot->>'quantity')::int else 1 end;
    if v_qty < 1 or v_qty > v_have then
      raise exception 'Quantidade maior do que a disponível no Excesso.' using errcode = 'P0001';
    end if;
    -- mesmo cálculo de tcgdexRefOf (lib/prices.js)
    m := regexp_match(v_slot->>'image_url', '^https://assets\.tcgdex\.net/[a-z-]+/[^/]+/([A-Za-z0-9._-]+)/([A-Za-z0-9]+)(/|$)');
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'tcgdex_id', coalesce(nullif(v_slot->>'tcgdex_id', ''), case when m is not null then m[1] || '-' || m[2] end),
      'name', left(coalesce(nullif(card->>'name', ''), 'Carta'), 80),
      'image_url', v_slot->>'image_url',
      'pokemon_id', case when coalesce(v_slot->>'pokemon_id', '') ~ '^[0-9]{1,4}$' then (v_slot->>'pokemon_id')::int
                         when coalesce(card->>'pokemon_id', '') ~ '^[0-9]{1,4}$' then (card->>'pokemon_id')::int end,
      'language', v_slot->'language',
      'quantity', v_qty,
      'folha_id', card->>'folha_id',
      'slot', (card->>'slot')::int));
  end loop;
  return v_out;
end;
$$;

-- Antes de gravar a proposta: id/datas do servidor e cartas conferidas
create or replace function public.trades_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.id := gen_random_uuid();
  new.created_at := now();
  new.updated_at := now();
  new.offer := public.trade_check_cards(new.proposer_id, new.offer, false);  -- o que eu dou: meu Excesso
  new.request := public.trade_check_cards(new.receiver_id, new.request, true); -- o que eu peço: Excesso público do outro
  return new;
end;
$$;
drop trigger if exists trades_validate on public.trades;
create trigger trades_validate before insert on public.trades for each row execute function public.trades_validate();

-- Destinatário aceita ou recusa uma proposta pendente
create or replace function public.respond_trade(p_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  update public.trades
     set status = case when p_accept then 'accepted' else 'declined' end, seen_by_receiver = true, updated_at = now()
   where id = p_id and receiver_id = (select auth.uid()) and status = 'pending'
  returning status into v_status;
  if v_status is null then raise exception 'Proposta não encontrada ou já respondida.' using errcode = 'P0001'; end if;
  return v_status;
end;
$$;

-- Proponente desiste de uma pendente; qualquer um dos dois desiste de uma aceita (antes de concluir)
create or replace function public.cancel_trade(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  update public.trades set status = 'cancelled', updated_at = now()
   where id = p_id
     and ((status = 'pending' and proposer_id = (select auth.uid()))
       or (status = 'accepted' and (select auth.uid()) in (proposer_id, receiver_id)))
  returning status into v_status;
  if v_status is null then raise exception 'Não é possível cancelar esta troca.' using errcode = 'P0001'; end if;
  return v_status;
end;
$$;

-- Marca como vistas as propostas recebidas (zera o contador do menu)
create or replace function public.mark_trades_seen()
returns void language sql security definer set search_path = '' as $$
  update public.trades set seen_by_receiver = true
   where receiver_id = (select auth.uid()) and not seen_by_receiver;
$$;

-- Tira do Excesso de p_user as cartas da lista (quantidade − n; zerou, o espaço fica vazio).
-- Carta sumida ou quantidade insuficiente: erro, e a troca inteira não acontece
create or replace function public.trade_take_cards(p_user uuid, p_cards jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_excesso uuid; card jsonb; v_folha uuid; v_idx int; v_slot jsonb; v_left int; v_take int; f record; i int;
begin
  select id into v_excesso from public.ficharios where user_id = p_user and name = '__excesso__' order by created_at limit 1;
  if v_excesso is null then raise exception 'O Excesso de quem ia dar as cartas não existe mais.' using errcode = 'P0001'; end if;
  perform 1 from public.folhas where fichario_id = v_excesso order by id for update; -- trava as folhas (ordem fixa)
  for card in select value from jsonb_array_elements(p_cards) loop
    v_folha := null; v_idx := null;
    v_take := case when coalesce(card->>'quantity', '') ~ '^[0-9]{1,2}$' then greatest(1, (card->>'quantity')::int) else 1 end;
    -- 1º: o espaço guardado na proposta, se ainda tem a mesma carta
    if coalesce(card->>'folha_id', '') ~ '^[0-9a-fA-F-]{36}$' and coalesce(card->>'slot', '') ~ '^[0-9]{1,4}$' then
      select fo.id, (card->>'slot')::int into v_folha, v_idx from public.folhas fo
       where fo.id = (card->>'folha_id')::uuid and fo.fichario_id = v_excesso and jsonb_typeof(fo.slots) = 'array'
         and fo.slots -> ((card->>'slot')::int) ->> 'image_url' = card->>'image_url';
    end if;
    -- 2º: a carta mudou de lugar; procura a mesma imagem e idioma em todo o Excesso
    if v_folha is null then
      for f in select fo.id, fo.slots from public.folhas fo
                where fo.fichario_id = v_excesso and jsonb_typeof(fo.slots) = 'array' order by fo.position loop
        for i in 0 .. jsonb_array_length(f.slots) - 1 loop
          if f.slots -> i ->> 'image_url' = card->>'image_url'
             and coalesce(f.slots -> i ->> 'language', '') = coalesce(card->>'language', '') then
            v_folha := f.id; v_idx := i; exit;
          end if;
        end loop;
        exit when v_folha is not null;
      end loop;
    end if;
    if v_folha is null then
      raise exception 'A carta % não está mais no Excesso. Cancelem e façam uma nova proposta.', coalesce(card->>'name', '') using errcode = 'P0001';
    end if;
    select slots -> v_idx into v_slot from public.folhas where id = v_folha;
    v_left := (case when coalesce(v_slot->>'quantity', '') ~ '^[0-9]{1,2}$' then (v_slot->>'quantity')::int else 1 end) - v_take;
    if v_left < 0 then
      raise exception 'Não há % unidade(s) de % no Excesso. Cancelem e façam uma nova proposta.', v_take, coalesce(card->>'name', '') using errcode = 'P0001';
    end if;
    if v_left > 0 then
      v_slot := jsonb_set(v_slot, '{quantity}', to_jsonb(v_left));
    else
      v_slot := jsonb_build_object('occupied', false,
        'colspan', coalesce(v_slot->'colspan', '1'::jsonb), 'rowspan', coalesce(v_slot->'rowspan', '1'::jsonb),
        'image_url', null, 'collection', null, 'language', null, 'rarity', null, 'notes', null);
    end if;
    update public.folhas set slots = jsonb_set(slots, array[v_idx::text], v_slot) where id = v_folha;
  end loop;
end;
$$;

-- Marca como conseguidas, na lista de desejos de p_user, as cartas recebidas (tcgdex_id vem do servidor, ver trade_check_cards)
create or replace function public.trade_mark_wishlist(p_user uuid, p_cards jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.wishlist w set obtained_at = now()
   where w.user_id = p_user and w.obtained_at is null
     and w.tcgdex_id in (select c->>'tcgdex_id' from jsonb_array_elements(p_cards) c where c->>'tcgdex_id' is not null);
$$;

-- "Confirmar troca realizada": quando os dois confirmam, tira as cartas de cada Excesso e conclui
create or replace function public.confirm_trade(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare t public.trades%rowtype; v_me uuid := (select auth.uid());
begin
  select * into t from public.trades where id = p_id for update;
  if not found or v_me is null or v_me not in (t.proposer_id, t.receiver_id) then
    raise exception 'Troca não encontrada.' using errcode = 'P0001';
  end if;
  if t.status <> 'accepted' then raise exception 'A troca precisa estar aceita para confirmar.' using errcode = 'P0001'; end if;
  if v_me = t.proposer_id then t.proposer_confirmed := true; else t.receiver_confirmed := true; end if;
  if t.proposer_confirmed and t.receiver_confirmed then
    perform public.trade_take_cards(t.proposer_id, t.offer);   -- o proponente deu as cartas de offer
    perform public.trade_take_cards(t.receiver_id, t.request); -- o destinatário deu as cartas de request
    perform public.trade_mark_wishlist(t.receiver_id, t.offer);
    perform public.trade_mark_wishlist(t.proposer_id, t.request);
    t.status := 'completed';
  end if;
  update public.trades set proposer_confirmed = t.proposer_confirmed, receiver_confirmed = t.receiver_confirmed,
         status = t.status, updated_at = now()
   where id = p_id;
  return t.status;
end;
$$;

-- Funções internas não podem ser chamadas pelo app; as de ação, só por quem está logado
revoke execute on function public.trade_take_cards(uuid, jsonb), public.trade_mark_wishlist(uuid, jsonb),
  public.trade_check_cards(uuid, jsonb, boolean), public.trades_validate(), public.trades_limit() from public, anon, authenticated;
revoke execute on function public.respond_trade(uuid, boolean), public.cancel_trade(uuid), public.mark_trades_seen(), public.confirm_trade(uuid) from public, anon;
grant execute on function public.respond_trade(uuid, boolean), public.cancel_trade(uuid), public.mark_trades_seen(), public.confirm_trade(uuid) to authenticated;

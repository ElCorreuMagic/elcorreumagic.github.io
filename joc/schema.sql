-- EL CORREU MÀGIC · Base de dades del joc. Executa-ho UNA vegada a Supabase → SQL Editor → Run.

create table public.card_catalog (card_id text primary key);
create table public.pack_types (id text primary key, cost int not null check (cost > 0), cards int not null check (cards > 0));
create table public.game_config (key text primary key, value int not null);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  points int not null default 0 check (points >= 0),
  wins int not null default 0, losses int not null default 0,
  packs_bought int not null default 0, packs_opened int not null default 0,
  created_at timestamptz not null default now());
create table public.collection (
  user_id uuid references public.profiles(id) on delete cascade,
  card_id text references public.card_catalog(card_id),
  copies int not null check (copies > 0), primary key (user_id, card_id));
create table public.user_packs (
  user_id uuid references public.profiles(id) on delete cascade,
  pack_type text references public.pack_types(id),
  qty int not null default 0 check (qty >= 0), primary key (user_id, pack_type));
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null, cards jsonb not null, is_active boolean not null default false,
  created_at timestamptz not null default now());
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','won','lost','abandoned')));

-- Dades inicials (canvia'n els valors aquí quan vulguis)
insert into public.card_catalog values ('Albus_Dumbledore_1'),('carta_hogwarts_1'),('draco_1'),('HAGRID_1'),('Harry_Potter_1'),
 ('Harry_Potter_Daurada'),('hermione_1'),('hermione_2'),('minerva_1'),('peeves'),('petunia_1'),('RON_weasley_1'),('snape_1');
insert into public.pack_types values ('basic', 100, 3);
insert into public.game_config values ('points_per_win',50),('deck_size',20),('max_copies',5),('deck_unlock_types',20);

-- SEGURETAT: ningú pot escriure directament; només llegir les seves pròpies dades.
alter table public.card_catalog enable row level security;
alter table public.pack_types enable row level security;
alter table public.game_config enable row level security;
alter table public.profiles enable row level security;
alter table public.collection enable row level security;
alter table public.user_packs enable row level security;
alter table public.decks enable row level security;
alter table public.matches enable row level security;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.collection, public.user_packs, public.decks to authenticated;
create policy own_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_collection on public.collection for select to authenticated using (user_id = (select auth.uid()));
create policy own_packs on public.user_packs for select to authenticated using (user_id = (select auth.uid()));
create policy own_decks on public.decks for select to authenticated using (user_id = (select auth.uid()));

-- Compte nou: perfil + col·lecció inicial (el contingut del mall predeterminat)
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, username) values (new.id, lower(coalesce(new.raw_user_meta_data->>'username','')));
  insert into collection(user_id, card_id, copies)
    select new.id, k, v::int from jsonb_each_text('{"Albus_Dumbledore_1":1,"carta_hogwarts_1":2,"draco_1":2,"HAGRID_1":2,"Harry_Potter_1":2,"Harry_Potter_Daurada":1,"hermione_1":2,"hermione_2":1,"minerva_1":1,"peeves":1,"petunia_1":2,"RON_weasley_1":2,"snape_1":1}'::jsonb) t(k, v);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Operacions atòmiques (cada funció és una transacció: o es fa tot o no es fa res)
create function public.start_match() returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  update matches set status = 'abandoned' where user_id = auth.uid() and status = 'open';
  insert into matches(user_id) values (auth.uid()) returning id into mid;
  return mid;
end $$;

create function public.finish_match(p_id uuid, p_won boolean) returns public.profiles language plpgsql security definer set search_path = public as $$
declare m matches; r profiles; pts int;
begin
  select * into m from matches where id = p_id and user_id = auth.uid() for update;
  if not found or m.status <> 'open' then raise exception 'Partida no vàlida o ja tancada'; end if;
  if p_won and now() - m.started_at < interval '45 seconds' then raise exception 'Partida massa curta per comptar com a victòria'; end if;
  update matches set status = case when p_won then 'won' else 'lost' end where id = p_id;
  select value into pts from game_config where key = 'points_per_win';
  if p_won then update profiles set wins = wins + 1, points = points + pts where id = auth.uid() returning * into r;
  else update profiles set losses = losses + 1 where id = auth.uid() returning * into r; end if;
  return r;
end $$;

create function public.buy_pack(p_type text default 'basic') returns public.profiles language plpgsql security definer set search_path = public as $$
declare c int; r profiles;
begin
  select cost into c from pack_types where id = p_type;
  if not found then raise exception 'Tipus de sobre desconegut'; end if;
  update profiles set points = points - c, packs_bought = packs_bought + 1 where id = auth.uid() and points >= c returning * into r;
  if not found then raise exception 'No tens prou punts'; end if;
  insert into user_packs(user_id, pack_type, qty) values (auth.uid(), p_type, 1)
    on conflict (user_id, pack_type) do update set qty = user_packs.qty + 1;
  return r;
end $$;

create function public.open_pack(p_type text default 'basic') returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; got jsonb := '[]'; c text;
begin
  select cards into n from pack_types where id = p_type;
  if not found then raise exception 'Tipus de sobre desconegut'; end if;
  update user_packs set qty = qty - 1 where user_id = auth.uid() and pack_type = p_type and qty > 0;
  if not found then raise exception 'No tens cap sobre per obrir'; end if;
  for i in 1..n loop
    select card_id into c from card_catalog order by random() limit 1;
    insert into collection(user_id, card_id, copies) values (auth.uid(), c, 1)
      on conflict (user_id, card_id) do update set copies = collection.copies + 1;
    got := got || to_jsonb(c);
  end loop;
  update profiles set packs_opened = packs_opened + 1 where id = auth.uid();
  return got;
end $$;

create function public.save_deck(p_name text, p_cards jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare k text; v int; owned int; total int := 0; need int; mx int; sz int; did uuid;
begin
  select value into need from game_config where key = 'deck_unlock_types';
  select value into mx from game_config where key = 'max_copies';
  select value into sz from game_config where key = 'deck_size';
  if (select count(*) from collection where user_id = auth.uid()) < need then
    raise exception 'Creació de malls bloquejada: calen % tipus de carta diferents', need; end if;
  if jsonb_typeof(p_cards) <> 'object' or length(coalesce(trim(p_name),'')) not between 1 and 30 then raise exception 'Mall invàlid'; end if;
  for k, v in select key, value::int from jsonb_each_text(p_cards) loop
    if v <= 0 or v > mx then raise exception 'Màxim % còpies de cada carta', mx; end if;
    select copies into owned from collection where user_id = auth.uid() and card_id = k;
    if owned is null or owned < v then raise exception 'No tens prou còpies de %', k; end if;
    total := total + v;
  end loop;
  if total <> sz then raise exception 'El mall ha de tenir exactament % cartes', sz; end if;
  update decks set is_active = false where user_id = auth.uid();
  insert into decks(user_id, name, cards, is_active) values (auth.uid(), trim(p_name), p_cards, true) returning id into did;
  return did;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.start_match(), public.finish_match(uuid,boolean), public.buy_pack(text),
  public.open_pack(text), public.save_deck(text,jsonb) to authenticated;

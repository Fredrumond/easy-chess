-- Análise, orientação e número estável nas partidas da conta;
-- preferências e estudos do usuário.

alter table public.account_games
  add column engine jsonb,
  add column orientation text,
  add column account_number integer;

with numbered as (
  select
    id,
    row_number() over (
      partition by user_id
      order by imported_at asc nulls last, created_at asc, id asc
    ) as n
  from public.account_games
)
update public.account_games as g
set account_number = numbered.n
from numbered
where g.id = numbered.id
  and g.account_number is null;

alter table public.account_games
  alter column account_number set not null;

alter table public.account_games
  add constraint account_games_user_id_account_number_key unique (user_id, account_number);

create or replace function public.account_games_assign_number()
returns trigger
language plpgsql
as $$
begin
  if new.account_number is null then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    select coalesce(max(account_number), 0) + 1
      into new.account_number
      from public.account_games
      where user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger account_games_assign_number
  before insert on public.account_games
  for each row
  execute function public.account_games_assign_number();

create table public.account_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nick text not null default '',
  last_chesscom_sync_at timestamptz,
  compare_move_count integer not null default 10,
  compare_lockstep boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.account_prefs enable row level security;

revoke all on table public.account_prefs from anon, public;

grant select, insert, update on table public.account_prefs to authenticated;

revoke delete, truncate on table public.account_games from authenticated;
revoke delete, truncate on table public.account_prefs from authenticated;

create policy account_prefs_select_own
  on public.account_prefs
  for select
  to authenticated
  using (user_id = auth.uid());

create policy account_prefs_insert_own
  on public.account_prefs
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy account_prefs_update_own
  on public.account_prefs
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table public.account_studies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  color text not null default 'white',
  lines jsonb not null default '[[]]'::jsonb,
  notes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_studies_color_check check (color in ('white', 'black'))
);

create index account_studies_user_id_created_at_idx
  on public.account_studies (user_id, created_at desc);

alter table public.account_studies enable row level security;

revoke all on table public.account_studies from anon, public;

grant select, insert, update, delete on table public.account_studies to authenticated;

create policy account_studies_select_own
  on public.account_studies
  for select
  to authenticated
  using (user_id = auth.uid());

create policy account_studies_insert_own
  on public.account_studies
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy account_studies_update_own
  on public.account_studies
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy account_studies_delete_own
  on public.account_studies
  for delete
  to authenticated
  using (user_id = auth.uid());

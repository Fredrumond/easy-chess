drop table if exists public.chesscom_games cascade;

create table public.account_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fingerprint text not null,
  pgn text not null,
  white text not null default '',
  black text not null default '',
  result text not null default '*',
  played_on text not null default '',
  event text not null default '',
  white_elo text not null default '',
  black_elo text not null default '',
  termination text not null default '',
  source text not null default '',
  imported_at timestamptz,
  eco text not null default '',
  opening text not null default '',
  opening_ply integer not null default 0,
  time_control text not null default '',
  end_time text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);

create index account_games_user_id_imported_at_idx
  on public.account_games (user_id, imported_at desc);

alter table public.account_games enable row level security;

revoke all on table public.account_games from anon, public;

grant select, insert, update on table public.account_games to authenticated;

create policy account_games_select_own
  on public.account_games
  for select
  to authenticated
  using (user_id = auth.uid());

create policy account_games_insert_own
  on public.account_games
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy account_games_update_own
  on public.account_games
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

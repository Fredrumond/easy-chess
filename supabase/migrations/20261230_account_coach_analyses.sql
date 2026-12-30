-- Análise do treinador: uma linha por partida da conta.
-- SELECT/INSERT do dono; sem UPDATE/DELETE nesta entrega.

create table public.account_coach_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fingerprint text not null,
  analysis jsonb not null,
  tactical_themes jsonb not null default '[]'::jsonb,
  critical_moments jsonb not null default '[]'::jsonb,
  study_concepts jsonb not null default '[]'::jsonb,
  model text not null,
  created_at timestamptz not null default now(),
  constraint account_coach_analyses_user_id_fingerprint_key unique (user_id, fingerprint),
  constraint account_coach_analyses_game_fkey
    foreign key (user_id, fingerprint)
    references public.account_games (user_id, fingerprint)
    on delete cascade
);

alter table public.account_coach_analyses enable row level security;

revoke all on table public.account_coach_analyses from anon, public;

grant select, insert on table public.account_coach_analyses to authenticated;

revoke update, delete, truncate on table public.account_coach_analyses from authenticated;

create policy account_coach_analyses_select_own
  on public.account_coach_analyses
  for select
  to authenticated
  using (user_id = auth.uid());

create policy account_coach_analyses_insert_own
  on public.account_coach_analyses
  for insert
  to authenticated
  with check (user_id = auth.uid());

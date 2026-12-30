-- Grants de partidas e preferências sem DELETE; DELETE só em estudos.

revoke delete, truncate on table public.account_games from authenticated;
revoke delete, truncate on table public.account_prefs from authenticated;

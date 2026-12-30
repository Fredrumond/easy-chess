-- Gerar de novo a análise do treinador: o dono pode trocar o conteúdo da própria linha.
-- user_id, fingerprint e id ficam fora do grant; DELETE continua bloqueado.

grant update (analysis, tactical_themes, critical_moments, study_concepts, model, created_at)
  on table public.account_coach_analyses to authenticated;

create policy account_coach_analyses_update_own
  on public.account_coach_analyses
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

import { fromCoachRow, toCoachRow } from "../js/cloud-coach.js";
import { isAllowedUserId, parseAllowedUserIds } from "./allowlist.js";
import { isEngineComplete } from "./engine.js";
import { ERROR_CLASS, MESSAGES } from "./errors.js";
import { requestCoachCompletion } from "./openrouter.js";
import { buildLlmPayload } from "./payload.js";
import { plyCountOf } from "./pgn.js";
import { validateCitedMoves } from "./san.js";
import {
  fetchAccountGame,
  fetchAuthUser,
  fetchCoachRow,
  fetchNick,
  insertCoachRow,
  updateCoachRow,
} from "./supabase.js";

const FINGERPRINT_MAX = 200;
export const ANALYSIS_VERSION = 2;

function asText(value) {
  return value == null ? "" : String(value).trim();
}

function fail(status, errorClass, message) {
  return { ok: false, status, errorClass, message, reused: false };
}

function mapRow(row, reused) {
  return {
    ok: true,
    status: 200,
    reused,
    analysis: fromCoachRow(row),
  };
}

export async function analyzeCoachRequest({ env, accessToken, fingerprint, regenerate = false, fetchFn = fetch } = {}) {
  const key = asText(fingerprint);
  if (!key || key.length > FINGERPRINT_MAX) {
    return fail(400, ERROR_CLASS.validation, MESSAGES.fingerprint);
  }
  if (!asText(accessToken)) {
    return fail(401, ERROR_CLASS.auth, MESSAGES.auth);
  }

  const auth = await fetchAuthUser(env, accessToken, fetchFn);
  if (!auth.ok) return fail(401, ERROR_CLASS.auth, MESSAGES.auth);

  const allowed = parseAllowedUserIds(env.COACH_ALLOWED_USER_IDS);
  if (!isAllowedUserId(auth.userId, allowed)) {
    return fail(403, ERROR_CLASS.allowlist, MESSAGES.allowlist);
  }

  const existing = await fetchCoachRow(env, accessToken, key, fetchFn);
  if (!existing.ok) return fail(502, ERROR_CLASS.generic, MESSAGES.generic);
  if (existing.row && !regenerate) return mapRow(existing.row, true);

  const loaded = await fetchAccountGame(env, accessToken, key, fetchFn);
  if (!loaded.ok) return fail(502, ERROR_CLASS.generic, MESSAGES.generic);
  if (!loaded.game) return fail(400, ERROR_CLASS.validation, MESSAGES.fingerprint);

  const plyCount = plyCountOf(loaded.game.pgn);
  if (!isEngineComplete(loaded.game.engine, plyCount)) {
    return fail(400, ERROR_CLASS.engine, MESSAGES.engine);
  }

  const prefs = await fetchNick(env, accessToken, fetchFn);
  const payload = buildLlmPayload({
    game: loaded.game,
    nick: prefs.nick,
    engine: loaded.game.engine,
  });

  const completion = await requestCoachCompletion({ env, payload, fetchFn });
  if (!completion.ok) {
    return fail(completion.status, completion.errorClass, completion.message);
  }

  if (!validateCitedMoves(loaded.game.pgn, completion.json)) {
    return fail(422, ERROR_CLASS.validation, MESSAGES.validation);
  }

  if (!asText(completion.json.analysis?.summary)) {
    return fail(502, ERROR_CLASS.generic, MESSAGES.generic);
  }

  // Só entram os momentos que o motor escolheu, mesmo que o modelo acrescente outros.
  const chosen = new Set(payload.key_moments.map((moment) => moment.ply));
  const moments = Array.isArray(completion.json.critical_moments) ? completion.json.critical_moments : [];

  const row = toCoachRow({
    fingerprint: key,
    analysis: { ...completion.json.analysis, version: ANALYSIS_VERSION },
    tacticalThemes: completion.json.tactical_themes,
    criticalMoments: moments.filter((moment) => chosen.has(Number(moment?.ply))),
    studyConcepts: completion.json.study_concepts,
    model: completion.model,
  });
  // A análise antiga só sai depois que a nova passou pelas conferências.
  const saved = existing.row
    ? await updateCoachRow(env, accessToken, existing.row.id, row, fetchFn)
    : await insertCoachRow(env, accessToken, row, fetchFn);
  if (!saved.ok) return fail(502, ERROR_CLASS.generic, MESSAGES.generic);
  return mapRow(saved.row || { ...row, created_at: new Date().toISOString() }, false);
}

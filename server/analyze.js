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
} from "./supabase.js";

const FINGERPRINT_MAX = 200;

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

export async function analyzeCoachRequest({ env, accessToken, fingerprint, fetchFn = fetch } = {}) {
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
  if (existing.row) return mapRow(existing.row, true);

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

  const row = toCoachRow({
    fingerprint: key,
    analysis: completion.json.analysis,
    tacticalThemes: completion.json.tactical_themes,
    criticalMoments: completion.json.critical_moments,
    studyConcepts: completion.json.study_concepts,
    model: completion.model,
  });
  const inserted = await insertCoachRow(env, accessToken, row, fetchFn);
  if (!inserted.ok) return fail(502, ERROR_CLASS.generic, MESSAGES.generic);
  return mapRow(inserted.row || { ...row, created_at: new Date().toISOString() }, false);
}

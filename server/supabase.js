function asText(value) {
  return value == null ? "" : String(value);
}

function restHeaders(env, accessToken) {
  return {
    apikey: env.SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
}

function restUrl(env, table, query) {
  const base = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  return `${base}/rest/v1/${table}?${query}`;
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function fetchAuthUser(env, accessToken, fetchFn = fetch) {
  const base = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const response = await fetchFn(`${base}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (response.status === 401 || response.status === 403) return { ok: false, status: 401 };
  if (!response.ok) return { ok: false, status: 401 };
  const user = await readJson(response);
  const userId = asText(user?.id).trim();
  if (!userId) return { ok: false, status: 401 };
  return { ok: true, userId, email: asText(user?.email).trim() };
}

export async function fetchAccountGame(env, accessToken, fingerprint, fetchFn = fetch) {
  const url = restUrl(
    env,
    "account_games",
    `fingerprint=eq.${encodeURIComponent(fingerprint)}&select=fingerprint,pgn,white,black,white_elo,black_elo,eco,opening,engine&limit=1`
  );
  const response = await fetchFn(url, { headers: restHeaders(env, accessToken) });
  if (!response.ok) return { ok: false, status: response.status };
  const rows = await readJson(response);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return { ok: true, game: null };
  return {
    ok: true,
    game: {
      fingerprint: asText(row.fingerprint).trim(),
      pgn: asText(row.pgn),
      white: asText(row.white),
      black: asText(row.black),
      whiteElo: asText(row.white_elo),
      blackElo: asText(row.black_elo),
      eco: asText(row.eco),
      opening: asText(row.opening),
      engine: row.engine,
    },
  };
}

export async function fetchCoachRow(env, accessToken, fingerprint, fetchFn = fetch) {
  const url = restUrl(
    env,
    "account_coach_analyses",
    `fingerprint=eq.${encodeURIComponent(fingerprint)}&select=id,fingerprint,analysis,tactical_themes,critical_moments,study_concepts,model,created_at&limit=1`
  );
  const response = await fetchFn(url, { headers: restHeaders(env, accessToken) });
  if (!response.ok) return { ok: false, status: response.status };
  const rows = await readJson(response);
  const row = Array.isArray(rows) ? rows[0] : null;
  return { ok: true, row: row || null };
}

export async function fetchNick(env, accessToken, fetchFn = fetch) {
  const url = restUrl(env, "account_prefs", "select=nick&limit=1");
  const response = await fetchFn(url, { headers: restHeaders(env, accessToken) });
  if (!response.ok) return { ok: true, nick: "" };
  const rows = await readJson(response);
  const row = Array.isArray(rows) ? rows[0] : rows;
  return { ok: true, nick: asText(row?.nick).trim() };
}

export async function updateCoachRow(env, accessToken, id, body, fetchFn = fetch) {
  const { fingerprint: _fingerprint, ...content } = body;
  const url = restUrl(env, "account_coach_analyses", `id=eq.${encodeURIComponent(id)}`);
  const response = await fetchFn(url, {
    method: "PATCH",
    headers: {
      ...restHeaders(env, accessToken),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({ ...content, created_at: new Date().toISOString() }),
  });
  if (!response.ok) return { ok: false, status: response.status };
  const rows = await readJson(response);
  // Sem permissão, a RLS devolve lista vazia em vez de erro.
  const row = Array.isArray(rows) ? rows[0] : null;
  return row ? { ok: true, row } : { ok: false, status: 404 };
}

export async function insertCoachRow(env, accessToken, body, fetchFn = fetch) {
  const base = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const response = await fetchFn(`${base}/rest/v1/account_coach_analyses`, {
    method: "POST",
    headers: {
      ...restHeaders(env, accessToken),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) return { ok: false, status: response.status };
  const rows = await readJson(response);
  const row = Array.isArray(rows) ? rows[0] : rows;
  return { ok: true, row };
}

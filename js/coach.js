export const ENGINE_MIN_DEPTH = 13;

export const COACH_MESSAGES = {
  unavailable: "A análise do treinador não está disponível.",
  engine: "Analise a partida com o motor antes de pedir a análise do treinador.",
  auth: "Sessão inválida. Entre de novo.",
  allowlist: "A análise do treinador não está disponível para esta conta.",
  cap: "O limite de uso do treinador foi atingido. Tente de novo mais tarde.",
  validation: "A análise gerada não conferiu com a partida. Tente de novo.",
  timeout: "O treinador demorou demais. Tente de novo.",
  network: "Sem conexão. Verifique a internet e tente de novo.",
  generic: "Não foi possível gerar a análise do treinador. Tente de novo.",
};

function asText(value) {
  return value == null ? "" : String(value);
}

function engineRow(engine, ply) {
  if (!engine || typeof engine !== "object" || Array.isArray(engine)) return null;
  const row = engine[ply] ?? engine[String(ply)];
  return row && typeof row === "object" ? row : null;
}

function rowReady(row, ply) {
  if (!row || (Number(row.depth) || 0) < ENGINE_MIN_DEPTH) return false;
  if (ply === 0) return true;
  return Boolean(row.klass);
}

export function isGameEngineComplete(engine, plyCount) {
  const total = Number(plyCount);
  if (!Number.isInteger(total) || total < 1) return false;
  for (let ply = 0; ply < total; ply += 1) {
    if (!rowReady(engineRow(engine, ply), ply)) return false;
  }
  return true;
}

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError" || name === "AbortError" || name === "TimeoutError") {
    return true;
  }
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed|aborted|timeout/i.test(message);
}

export function mapCoachHttpError(status, error) {
  if (isNetworkError(error) || (error && /timeout|aborted/i.test(asText(error.name) + asText(error.message)))) {
    if (error && (error.name === "AbortError" || error.name === "TimeoutError" || /timeout/i.test(asText(error.message)))) {
      return { message: COACH_MESSAGES.timeout, code: "timeout" };
    }
    return { message: COACH_MESSAGES.network, code: "network" };
  }
  if (status === 400) return { message: COACH_MESSAGES.engine, code: "engine" };
  if (status === 401) return { message: COACH_MESSAGES.auth, code: "auth" };
  if (status === 403) return { message: COACH_MESSAGES.allowlist, code: "allowlist" };
  if (status === 402 || status === 429) return { message: COACH_MESSAGES.cap, code: "cap" };
  if (status === 422) return { message: COACH_MESSAGES.validation, code: "validation" };
  if (status === 504) return { message: COACH_MESSAGES.timeout, code: "timeout" };
  return { message: COACH_MESSAGES.generic, code: "generic" };
}

export function createCoach(deps = {}) {
  const apiUrl = asText(deps.apiUrl).trim().replace(/\/+$/, "");
  const getCoachAnalysis = typeof deps.getCoachAnalysis === "function" ? deps.getCoachAnalysis : null;
  const getAccessToken = typeof deps.getAccessToken === "function" ? deps.getAccessToken : async () => "";
  const fetchFn = typeof deps.fetchFn === "function" ? deps.fetchFn : fetch;

  function isConfigured() {
    return Boolean(apiUrl);
  }

  async function getAnalysis(fingerprint) {
    if (typeof getCoachAnalysis !== "function") {
      return { ok: false, message: COACH_MESSAGES.unavailable };
    }
    const result = await getCoachAnalysis(fingerprint);
    if (!result?.ok) {
      return { ok: false, message: result?.message || COACH_MESSAGES.generic };
    }
    return { ok: true, analysis: result.analysis || null };
  }

  async function requestAnalysis(fingerprint, { regenerate = false } = {}) {
    if (!isConfigured()) {
      return { ok: false, message: COACH_MESSAGES.unavailable, code: "unavailable" };
    }
    const key = asText(fingerprint).trim();
    if (!key) return { ok: false, message: COACH_MESSAGES.generic, code: "generic" };
    let token = "";
    try {
      token = asText(await getAccessToken()).trim();
    } catch (error) {
      return { ok: false, ...mapCoachHttpError(0, error) };
    }
    if (!token) return { ok: false, message: COACH_MESSAGES.auth, code: "auth" };
    try {
      const response = await fetchFn(`${apiUrl}/coach/analyze`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(regenerate ? { fingerprint: key, regenerate: true } : { fingerprint: key }),
      });
      let body = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      if (!response.ok) {
        const mapped = mapCoachHttpError(response.status);
        return { ok: false, message: mapped.message, code: mapped.code, status: response.status };
      }
      return { ok: true, reused: body?.reused === true, analysis: body?.analysis || null };
    } catch (error) {
      return { ok: false, ...mapCoachHttpError(0, error) };
    }
  }

  return {
    isConfigured,
    getAnalysis,
    requestAnalysis,
  };
}

export const CLOUD_COACH_TABLE = "account_coach_analyses";

export const CLOUD_COACH_MESSAGES = {
  unavailable: "O serviço de contas está indisponível.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  read: "Não foi possível carregar a análise do treinador. Tente de novo.",
  generic: "Não foi possível guardar a análise do treinador na conta. Tente de novo.",
};

const SELECT_COLUMNS = [
  "id",
  "user_id",
  "fingerprint",
  "analysis",
  "tactical_themes",
  "critical_moments",
  "study_concepts",
  "model",
  "created_at",
].join(", ");

function asText(value) {
  return value == null ? "" : String(value);
}

function asIso(value) {
  if (value == null || value === "") return null;
  const text = typeof value === "string" ? value : String(value);
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? text : null;
}

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError") return true;
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(message);
}

export function mapCoachError(error, kind = "write") {
  if (isNetworkError(error)) return CLOUD_COACH_MESSAGES.connection;
  return kind === "read" ? CLOUD_COACH_MESSAGES.read : CLOUD_COACH_MESSAGES.generic;
}

function fail(message) {
  return { ok: false, message };
}

export function toCoachRow(payload) {
  return {
    fingerprint: asText(payload?.fingerprint).trim(),
    analysis: asObject(payload?.analysis),
    tactical_themes: asArray(payload?.tacticalThemes ?? payload?.tactical_themes),
    critical_moments: asArray(payload?.criticalMoments ?? payload?.critical_moments),
    study_concepts: asArray(payload?.studyConcepts ?? payload?.study_concepts),
    model: asText(payload?.model).trim(),
  };
}

export function fromCoachRow(row) {
  if (!row) return null;
  const createdAt = asIso(row.created_at) || asText(row.created_at) || undefined;
  return {
    id: asText(row.id).trim() || undefined,
    fingerprint: asText(row.fingerprint).trim(),
    analysis: asObject(row.analysis),
    tacticalThemes: asArray(row.tactical_themes),
    criticalMoments: asArray(row.critical_moments),
    studyConcepts: asArray(row.study_concepts),
    model: asText(row.model).trim(),
    createdAt,
  };
}

export function createCloudCoach(deps = {}) {
  const getClient = typeof deps.getClient === "function" ? deps.getClient : () => null;

  function isAvailable() {
    const client = getClient();
    return Boolean(client && typeof client.from === "function");
  }

  async function getCoachAnalysis(fingerprint) {
    if (!isAvailable()) return fail(CLOUD_COACH_MESSAGES.unavailable);
    const key = asText(fingerprint).trim();
    if (!key) return { ok: true, analysis: null };
    try {
      const client = getClient();
      const { data, error } = await client
        .from(CLOUD_COACH_TABLE)
        .select(SELECT_COLUMNS)
        .eq("fingerprint", key)
        .maybeSingle();
      if (error) return fail(mapCoachError(error, "read"));
      return { ok: true, analysis: fromCoachRow(data) };
    } catch (err) {
      return fail(mapCoachError(err, "read"));
    }
  }

  async function insertCoachAnalysis(payload) {
    if (!isAvailable()) return fail(CLOUD_COACH_MESSAGES.unavailable);
    const row = toCoachRow(payload);
    if (!row.fingerprint || !row.model) return fail(CLOUD_COACH_MESSAGES.generic);
    try {
      const client = getClient();
      const { data, error } = await client
        .from(CLOUD_COACH_TABLE)
        .insert(row)
        .select(SELECT_COLUMNS)
        .maybeSingle();
      if (error) return fail(mapCoachError(error));
      return { ok: true, analysis: fromCoachRow(data || row) };
    } catch (err) {
      return fail(mapCoachError(err));
    }
  }

  return {
    isAvailable,
    getCoachAnalysis,
    insertCoachAnalysis,
  };
}

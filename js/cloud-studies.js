export const CLOUD_STUDIES_TABLE = "account_studies";

export const CLOUD_STUDIES_MESSAGES = {
  unavailable: "O serviço de contas está indisponível.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  read: "Não foi possível carregar os estudos da conta. Tente de novo.",
  generic: "Não foi possível guardar o estudo na conta. Tente de novo.",
  remove: "Não foi possível excluir o estudo. Tente de novo.",
};

const SELECT_COLUMNS = ["id", "user_id", "name", "color", "lines", "notes", "created_at", "updated_at"].join(", ");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asText(value) {
  return value == null ? "" : String(value);
}

function asIso(value) {
  if (value == null || value === "") return null;
  const text = typeof value === "string" ? value : String(value);
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? text : null;
}

function isUuid(value) {
  return UUID_RE.test(asText(value).trim());
}

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError") return true;
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(message);
}

export function mapStudiesError(error, kind = "write") {
  if (isNetworkError(error)) return CLOUD_STUDIES_MESSAGES.connection;
  if (kind === "read") return CLOUD_STUDIES_MESSAGES.read;
  if (kind === "remove") return CLOUD_STUDIES_MESSAGES.remove;
  return CLOUD_STUDIES_MESSAGES.generic;
}

function fail(message) {
  return { ok: false, message };
}

function sanitizeLines(value) {
  const lines = (Array.isArray(value) ? value : [])
    .filter((line) => Array.isArray(line))
    .map((line) => line.map(String));
  return lines.length ? lines : [[]];
}

function sanitizeNotes(value) {
  const notes = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return notes;
  for (const [key, text] of Object.entries(value)) {
    if (typeof text === "string" && text.trim()) notes[key] = text;
  }
  return notes;
}

export function toStudyRow(study) {
  const row = {
    name: asText(study?.name).trim() || "Estudo",
    color: study?.color === "black" ? "black" : "white",
    lines: sanitizeLines(study?.lines),
    notes: sanitizeNotes(study?.notes),
    updated_at: new Date().toISOString(),
  };
  const id = asText(study?.id).trim();
  if (isUuid(id)) row.id = id;
  return row;
}

export function fromStudyRow(row) {
  const createdAt = asIso(row?.created_at) || asText(row?.created_at) || undefined;
  return {
    id: asText(row?.id).trim(),
    name: asText(row?.name).trim() || "Estudo",
    color: row?.color === "black" ? "black" : "white",
    lines: sanitizeLines(row?.lines),
    notes: sanitizeNotes(row?.notes),
    createdAt,
  };
}

export function createCloudStudies(deps = {}) {
  const getClient = typeof deps.getClient === "function" ? deps.getClient : () => null;

  function isAvailable() {
    const client = getClient();
    return Boolean(client && typeof client.from === "function");
  }

  async function listStudies() {
    if (!isAvailable()) return fail(CLOUD_STUDIES_MESSAGES.unavailable);
    try {
      const client = getClient();
      const { data, error } = await client
        .from(CLOUD_STUDIES_TABLE)
        .select(SELECT_COLUMNS)
        .order("created_at", { ascending: true });
      if (error) return fail(mapStudiesError(error, "read"));
      const studies = (Array.isArray(data) ? data : []).map(fromStudyRow);
      return { ok: true, studies };
    } catch (err) {
      return fail(mapStudiesError(err, "read"));
    }
  }

  async function upsertStudy(study) {
    if (!isAvailable()) return fail(CLOUD_STUDIES_MESSAGES.unavailable);
    try {
      const client = getClient();
      const row = toStudyRow(study);
      const options = row.id ? { onConflict: "id" } : undefined;
      const { data, error } = await client
        .from(CLOUD_STUDIES_TABLE)
        .upsert(row, options)
        .select(SELECT_COLUMNS)
        .maybeSingle();
      if (error) return fail(mapStudiesError(error));
      return { ok: true, study: fromStudyRow(data || row) };
    } catch (err) {
      return fail(mapStudiesError(err));
    }
  }

  async function deleteStudy(id) {
    if (!isAvailable()) return fail(CLOUD_STUDIES_MESSAGES.unavailable);
    const key = asText(id).trim();
    if (!key) return fail(CLOUD_STUDIES_MESSAGES.remove);
    try {
      const client = getClient();
      const { error } = await client.from(CLOUD_STUDIES_TABLE).delete().eq("id", key);
      if (error) return fail(mapStudiesError(error, "remove"));
      return { ok: true };
    } catch (err) {
      return fail(mapStudiesError(err, "remove"));
    }
  }

  return {
    isAvailable,
    listStudies,
    upsertStudy,
    deleteStudy,
  };
}

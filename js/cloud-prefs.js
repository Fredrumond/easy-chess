export const CLOUD_PREFS_TABLE = "account_prefs";

export const CLOUD_PREFS_MESSAGES = {
  unavailable: "O serviço de contas está indisponível.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  read: "Não foi possível carregar as preferências da conta. Tente de novo.",
  generic: "Não foi possível guardar as preferências na conta. Tente de novo.",
};

export const DEFAULT_PREFS = Object.freeze({
  nick: "",
  lastChessComSyncAt: null,
  compareMoveCount: 10,
  compareLockstep: true,
});

const SELECT_COLUMNS = [
  "user_id",
  "nick",
  "last_chesscom_sync_at",
  "compare_move_count",
  "compare_lockstep",
  "updated_at",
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

function asCompareMoveCount(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_PREFS.compareMoveCount;
}

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError") return true;
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(message);
}

export function mapPrefsError(error, kind = "write") {
  if (isNetworkError(error)) return CLOUD_PREFS_MESSAGES.connection;
  return kind === "read" ? CLOUD_PREFS_MESSAGES.read : CLOUD_PREFS_MESSAGES.generic;
}

function fail(message) {
  return { ok: false, message };
}

export function toPrefsRow(prefs) {
  return {
    nick: asText(prefs?.nick).trim(),
    last_chesscom_sync_at: asIso(prefs?.lastChessComSyncAt),
    compare_move_count: asCompareMoveCount(prefs?.compareMoveCount),
    compare_lockstep: prefs?.compareLockstep !== false,
    updated_at: new Date().toISOString(),
  };
}

export function fromPrefsRow(row) {
  if (!row) {
    return { ...DEFAULT_PREFS };
  }
  return {
    nick: asText(row.nick).trim(),
    lastChessComSyncAt: asIso(row.last_chesscom_sync_at),
    compareMoveCount: asCompareMoveCount(row.compare_move_count),
    compareLockstep: row.compare_lockstep !== false,
  };
}

export function createCloudPrefs(deps = {}) {
  const getClient = typeof deps.getClient === "function" ? deps.getClient : () => null;

  function isAvailable() {
    const client = getClient();
    return Boolean(client && typeof client.from === "function");
  }

  async function getPrefs() {
    if (!isAvailable()) return fail(CLOUD_PREFS_MESSAGES.unavailable);
    try {
      const client = getClient();
      const { data, error } = await client.from(CLOUD_PREFS_TABLE).select(SELECT_COLUMNS).maybeSingle();
      if (error) return fail(mapPrefsError(error, "read"));
      return { ok: true, prefs: fromPrefsRow(data) };
    } catch (err) {
      return fail(mapPrefsError(err, "read"));
    }
  }

  async function upsertPrefs(prefs) {
    if (!isAvailable()) return fail(CLOUD_PREFS_MESSAGES.unavailable);
    try {
      const client = getClient();
      const row = toPrefsRow(prefs);
      const { data, error } = await client
        .from(CLOUD_PREFS_TABLE)
        .upsert(row, { onConflict: "user_id" })
        .select(SELECT_COLUMNS)
        .maybeSingle();
      if (error) return fail(mapPrefsError(error));
      return { ok: true, prefs: fromPrefsRow(data || row) };
    } catch (err) {
      return fail(mapPrefsError(err));
    }
  }

  return {
    isAvailable,
    getPrefs,
    upsertPrefs,
  };
}

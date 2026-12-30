export const CHESSCOM_SOURCE = "chess.com";
export const ACCOUNT_PUSH_SOURCES = Object.freeze([CHESSCOM_SOURCE]);
export const CLOUD_GAMES_TABLE = "account_games";
export const LIST_PAGE_SIZE = 1000;
export const UPSERT_BATCH_SIZE = 200;

export const CLOUD_MESSAGES = {
  unavailable: "O serviço de contas está indisponível.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  read: "Não foi possível carregar as partidas da conta. Tente de novo.",
  generic: "Não foi possível guardar as partidas na conta. Tente de novo.",
  analysis: "Não foi possível guardar a análise na conta. Tente de novo.",
};

const SELECT_COLUMNS = [
  "id",
  "user_id",
  "fingerprint",
  "pgn",
  "white",
  "black",
  "result",
  "played_on",
  "event",
  "white_elo",
  "black_elo",
  "termination",
  "source",
  "imported_at",
  "eco",
  "opening",
  "opening_ply",
  "time_control",
  "end_time",
  "engine",
  "orientation",
  "account_number",
].join(", ");

function asText(value) {
  return value == null ? "" : String(value);
}

function asIso(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? value : null;
}

function asEngine(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function asOrientation(value) {
  return value === "white" || value === "black" ? value : null;
}

function asAccountNumber(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError") return true;
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(message);
}

export function mapCloudError(error, kind = "write") {
  if (isNetworkError(error)) return CLOUD_MESSAGES.connection;
  if (kind === "read") return CLOUD_MESSAGES.read;
  if (kind === "analysis") return CLOUD_MESSAGES.analysis;
  return CLOUD_MESSAGES.generic;
}

function fail(message) {
  return { ok: false, message };
}

export function isAccountPushSource(game) {
  return Boolean(asText(game?.fingerprint).trim() && asText(game?.pgn));
}

export function isDuplicateFingerprint(fingerprint, knownFingerprints) {
  const key = asText(fingerprint).trim();
  if (!key) return false;
  if (knownFingerprints instanceof Set) return knownFingerprints.has(key);
  if (Array.isArray(knownFingerprints)) return knownFingerprints.includes(key);
  return false;
}

export function toAccountRow(game) {
  const fingerprint = asText(game?.fingerprint).trim();
  const pgn = asText(game?.pgn);
  return {
    fingerprint,
    pgn,
    white: asText(game?.white),
    black: asText(game?.black),
    result: asText(game?.result) || "*",
    played_on: asText(game?.date),
    event: asText(game?.event),
    white_elo: asText(game?.whiteElo),
    black_elo: asText(game?.blackElo),
    termination: asText(game?.termination),
    source: asText(game?.source).trim(),
    imported_at: asIso(game?.importedAt),
    eco: asText(game?.eco),
    opening: asText(game?.opening),
    opening_ply: Number(game?.openingPly) > 0 ? Number(game.openingPly) : 0,
    time_control: asText(game?.timeControl),
    end_time: asText(game?.endTime),
  };
}

export function fromAccountRow(row) {
  const userId = asText(row?.user_id).trim();
  const engine = asEngine(row?.engine);
  const number = asAccountNumber(row?.account_number);
  const game = {
    id: asText(row?.id) || undefined,
    fingerprint: asText(row?.fingerprint).trim(),
    pgn: asText(row?.pgn),
    white: asText(row?.white),
    black: asText(row?.black),
    result: asText(row?.result) || "*",
    date: asText(row?.played_on),
    event: asText(row?.event),
    whiteElo: asText(row?.white_elo),
    blackElo: asText(row?.black_elo),
    termination: asText(row?.termination),
    source: asText(row?.source).trim(),
    importedAt: asIso(row?.imported_at) || asText(row?.imported_at) || new Date().toISOString(),
    eco: asText(row?.eco),
    opening: asText(row?.opening),
    openingPly: Number(row?.opening_ply) > 0 ? Number(row.opening_ply) : 0,
    timeControl: asText(row?.time_control),
    endTime: asText(row?.end_time),
    patterns: {},
    orientation: asOrientation(row?.orientation),
    accountUserId: userId || undefined,
  };
  if (engine) game.engine = engine;
  if (number) game.number = number;
  return game;
}

export function gamesEligibleForAccount(localGames, userId) {
  const current = asText(userId).trim();
  if (!current) return [];
  const list = Array.isArray(localGames) ? localGames : [];
  return list.filter((game) => {
    if (!isAccountPushSource(game)) return false;
    const owner = asText(game?.accountUserId).trim();
    if (owner && owner !== current) return false;
    return true;
  });
}

export async function commitNewAccountGames({ games, upsertGames, knownFingerprints, userId } = {}) {
  const current = asText(userId).trim();
  if (!current || typeof upsertGames !== "function") {
    return { ok: false, added: 0, skipped: 0, games: [], refused: true, message: CLOUD_MESSAGES.unavailable };
  }
  const known = knownFingerprints instanceof Set ? new Set(knownFingerprints) : new Set(knownFingerprints || []);
  const incoming = Array.isArray(games) ? games : [];
  const fresh = [];
  let skipped = 0;
  for (const game of incoming) {
    const fingerprint = asText(game?.fingerprint).trim();
    if (!fingerprint || !asText(game?.pgn) || isDuplicateFingerprint(fingerprint, known)) {
      skipped += 1;
      continue;
    }
    known.add(fingerprint);
    fresh.push(game);
  }
  if (!fresh.length) return { ok: true, added: 0, skipped, games: [] };
  const result = await upsertGames(fresh);
  if (!result?.ok) {
    return {
      ok: false,
      added: 0,
      skipped,
      games: [],
      message: result?.message || CLOUD_MESSAGES.generic,
    };
  }
  const saved = Array.isArray(result.games) ? result.games : fresh;
  for (const game of saved) game.accountUserId = current;
  return { ok: true, added: saved.length, skipped, games: saved };
}

export function mergeLocalWithAccount(localGames, accountGames) {
  const local = Array.isArray(localGames) ? localGames.slice() : [];
  const seen = new Set();
  for (const game of local) {
    const fingerprint = asText(game?.fingerprint).trim();
    if (fingerprint) seen.add(fingerprint);
  }
  const added = [];
  for (const remote of Array.isArray(accountGames) ? accountGames : []) {
    const fingerprint = asText(remote?.fingerprint).trim();
    if (!fingerprint || seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    added.push({
      ...remote,
      source: asText(remote?.source).trim(),
      patterns: remote?.patterns && typeof remote.patterns === "object" ? remote.patterns : {},
      orientation: remote?.orientation ?? null,
    });
  }
  return added.length ? added.concat(local) : local;
}

export function shouldPushAccountGames({ syncSucceeded, aborted, userId } = {}) {
  if (!syncSucceeded || aborted) return false;
  return Boolean(asText(userId).trim());
}

export function createCloudGames(deps = {}) {
  const getClient = typeof deps.getClient === "function" ? deps.getClient : () => null;

  function isAvailable() {
    const client = getClient();
    return Boolean(client && typeof client.from === "function");
  }

  async function listGames() {
    if (!isAvailable()) return fail(CLOUD_MESSAGES.unavailable);
    try {
      const client = getClient();
      const games = [];
      let from = 0;
      for (;;) {
        const to = from + LIST_PAGE_SIZE - 1;
        const { data, error } = await client
          .from(CLOUD_GAMES_TABLE)
          .select(SELECT_COLUMNS)
          .order("imported_at", { ascending: false })
          .range(from, to);
        if (error) return fail(mapCloudError(error, "read"));
        const rows = Array.isArray(data) ? data : [];
        for (const row of rows) games.push(fromAccountRow(row));
        if (rows.length < LIST_PAGE_SIZE) break;
        from += LIST_PAGE_SIZE;
      }
      return { ok: true, games };
    } catch (err) {
      return fail(mapCloudError(err, "read"));
    }
  }

  async function upsertGames(games) {
    if (!isAvailable()) return fail(CLOUD_MESSAGES.unavailable);
    try {
      const client = getClient();
      const rows = (Array.isArray(games) ? games : [])
        .map(toAccountRow)
        .filter((row) => row.fingerprint && row.pgn);
      const mapped = [];
      for (let i = 0; i < rows.length; i += UPSERT_BATCH_SIZE) {
        const batch = rows.slice(i, i + UPSERT_BATCH_SIZE);
        const { data, error } = await client
          .from(CLOUD_GAMES_TABLE)
          .upsert(batch, {
            onConflict: "user_id,fingerprint",
          })
          .select(SELECT_COLUMNS);
        if (error) return fail(mapCloudError(error));
        for (const row of Array.isArray(data) ? data : []) mapped.push(fromAccountRow(row));
      }
      return { ok: true, count: mapped.length, games: mapped };
    } catch (err) {
      return fail(mapCloudError(err));
    }
  }

  async function saveGameAnalysis({ fingerprint, engine, orientation } = {}) {
    if (!isAvailable()) return fail(CLOUD_MESSAGES.unavailable);
    const key = asText(fingerprint).trim();
    if (!key) return fail(CLOUD_MESSAGES.analysis);
    try {
      const client = getClient();
      const { error } = await client
        .from(CLOUD_GAMES_TABLE)
        .update({
          engine: asEngine(engine),
          orientation: asOrientation(orientation),
        })
        .eq("fingerprint", key);
      if (error) return fail(mapCloudError(error, "analysis"));
      return { ok: true };
    } catch (err) {
      return fail(mapCloudError(err, "analysis"));
    }
  }

  return {
    isAvailable,
    listGames,
    upsertGames,
    saveGameAnalysis,
  };
}

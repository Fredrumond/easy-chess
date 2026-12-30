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
].join(", ");

function asText(value) {
  return value == null ? "" : String(value);
}

function asIso(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? value : null;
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
  return kind === "read" ? CLOUD_MESSAGES.read : CLOUD_MESSAGES.generic;
}

function fail(message) {
  return { ok: false, message };
}

export function isAccountPushSource(game) {
  return ACCOUNT_PUSH_SOURCES.includes(asText(game?.source));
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
  return {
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
    orientation: null,
    accountUserId: userId || undefined,
  };
}

export function gamesEligibleForAccount(localGames, userId) {
  const current = asText(userId).trim();
  const list = Array.isArray(localGames) ? localGames : [];
  return list.filter((game) => {
    if (!isAccountPushSource(game)) return false;
    const fingerprint = asText(game?.fingerprint).trim();
    if (!fingerprint || !asText(game?.pgn)) return false;
    const owner = asText(game?.accountUserId).trim();
    if (owner && owner !== current) return false;
    return true;
  });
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
      let count = 0;
      for (let i = 0; i < rows.length; i += UPSERT_BATCH_SIZE) {
        const batch = rows.slice(i, i + UPSERT_BATCH_SIZE);
        const { error } = await client.from(CLOUD_GAMES_TABLE).upsert(batch, {
          onConflict: "user_id,fingerprint",
        });
        if (error) return fail(mapCloudError(error));
        count += batch.length;
      }
      return { ok: true, count };
    } catch (err) {
      return fail(mapCloudError(err));
    }
  }

  return {
    isAvailable,
    listGames,
    upsertGames,
  };
}

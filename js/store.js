const STORAGE_KEY = "easy_chess_store_v2";
const LEGACY_KEY = "easy_chess_games_v1";

export function parseLastChessComSyncAt(value) {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? value : null;
}

export function normalizeAccountFields(game) {
  if (!game || typeof game !== "object") return game;
  const fingerprint = typeof game.fingerprint === "string" ? game.fingerprint.trim() : "";
  const accountUserId = typeof game.accountUserId === "string" ? game.accountUserId.trim() : "";
  if (fingerprint) game.fingerprint = fingerprint;
  else delete game.fingerprint;
  if (accountUserId) game.accountUserId = accountUserId;
  else delete game.accountUserId;
  return game;
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      return {
        myName: typeof data.myName === "string" ? data.myName.trim() : "",
        compareMoveCount: Number(data.compareMoveCount) > 0 ? Number(data.compareMoveCount) : 10,
        compareLockstep: data.compareLockstep !== false,
        importAnchor: data.importAnchor || null,
        lastChessComSyncAt: parseLastChessComSyncAt(data.lastChessComSyncAt),
        games: Array.isArray(data.games) ? data.games.map(normalizeAccountFields) : [],
      };
    }
  } catch (_) {}

  try {
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    if (Array.isArray(old) && old.length) {
      const migrated = {
        myName: "",
        compareMoveCount: 10,
        compareLockstep: true,
        lastChessComSyncAt: null,
        games: old.map((g) => normalizeAccountFields({ ...g, patterns: g.patterns || {}, number: g.number || 0 })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (_) {}

  return { myName: "", compareMoveCount: 10, compareLockstep: true, lastChessComSyncAt: null, games: [] };
}

export function saveStore(payload) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

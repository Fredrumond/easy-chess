const STORAGE_KEY = "easy_chess_store_v2";
const LEGACY_KEY = "easy_chess_games_v1";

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
        games: Array.isArray(data.games) ? data.games : [],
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
        games: old.map((g) => ({ ...g, patterns: g.patterns || {}, number: g.number || 0 })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (_) {}

  return { myName: "", compareMoveCount: 10, compareLockstep: true, games: [] };
}

export function saveStore(payload) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

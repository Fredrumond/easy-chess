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

function asAnalysesMap(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function analysisEntry(game) {
  return {
    engine: game?.engine,
    patterns: game?.patterns && typeof game.patterns === "object" ? game.patterns : {},
    orientation: game?.orientation ?? null,
  };
}

export function extractLegacyAnalyses(games, existingMap = {}) {
  const map = { ...asAnalysesMap(existingMap) };
  for (const game of Array.isArray(games) ? games : []) {
    const fingerprint = typeof game?.fingerprint === "string" ? game.fingerprint.trim() : "";
    if (!fingerprint) continue;
    if (Object.hasOwn(map, fingerprint)) continue;
    map[fingerprint] = analysisEntry(game);
  }
  return map;
}

export function attachLocalAnalyses(games, gameAnalyses) {
  const map = asAnalysesMap(gameAnalyses);
  return (Array.isArray(games) ? games : []).map((game) => {
    const fingerprint = typeof game?.fingerprint === "string" ? game.fingerprint.trim() : "";
    const local = fingerprint && map[fingerprint] && typeof map[fingerprint] === "object" ? map[fingerprint] : null;
    if (!local) {
      return {
        ...game,
        patterns: {},
        orientation: null,
      };
    }
    return {
      ...game,
      engine: local.engine,
      patterns: local.patterns && typeof local.patterns === "object" ? local.patterns : {},
      orientation: local.orientation ?? null,
    };
  });
}

export function upsertLocalAnalysis(gameAnalyses, fingerprint, analysis) {
  const map = { ...asAnalysesMap(gameAnalyses) };
  const key = typeof fingerprint === "string" ? fingerprint.trim() : "";
  if (!key) return map;
  const prev = map[key] && typeof map[key] === "object" ? map[key] : {};
  const next = analysis && typeof analysis === "object" ? analysis : {};
  map[key] = {
    engine: Object.hasOwn(next, "engine") ? next.engine : prev.engine,
    patterns:
      next.patterns && typeof next.patterns === "object"
        ? next.patterns
        : prev.patterns && typeof prev.patterns === "object"
          ? prev.patterns
          : {},
    orientation: Object.hasOwn(next, "orientation") ? next.orientation : (prev.orientation ?? null),
  };
  return map;
}

function emptyWorkingStore() {
  return {
    myName: "",
    compareMoveCount: 10,
    compareLockstep: true,
    importAnchor: null,
    lastChessComSyncAt: null,
    gameAnalyses: {},
    games: [],
  };
}

export function loadStore() {
  try {
    localStorage.getItem(STORAGE_KEY);
    localStorage.getItem(LEGACY_KEY);
  } catch (_) {}
  return emptyWorkingStore();
}

export function saveStore(_payload) {
  /* Nick, análises, âncora, carimbo e compare não são mais fonte de trabalho.
     Chaves residuais já presentes no JSON permanecem intactas. */
}

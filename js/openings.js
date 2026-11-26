/**
 * Detecção de abertura (ECO) — base Lichess chess-openings.
 * Prefere window.OPENINGS_DATA (openings-data.js); fallback fetch openings.json.
 */
(function (global) {
  const byMoves = new Map();
  let ready = false;

  function ingest(entries) {
    byMoves.clear();
    for (const row of entries) {
      const moves = row[0];
      if (!moves) continue;
      byMoves.set(moves, {
        eco: row[1],
        name: row[2],
        n: String(moves).split(" ").length,
      });
    }
    ready = byMoves.size > 0;
    return ready;
  }

  function loadFromInline() {
    if (global.OPENINGS_DATA && Array.isArray(global.OPENINGS_DATA)) {
      return ingest(global.OPENINGS_DATA);
    }
    return false;
  }

  async function load(url) {
    if (ready) return true;
    if (loadFromInline()) return true;

    const res = await fetch(url || "./data/openings.json");
    if (!res.ok) throw new Error("Não foi possível carregar openings.json");
    const entries = await res.json();
    return ingest(entries);
  }

  function detect(sans) {
    const moves = (sans || []).map(String).filter(Boolean);
    if (!moves.length || !ready) return null;

    for (let len = moves.length; len >= 1; len--) {
      const key = moves.slice(0, len).join(" ");
      const hit = byMoves.get(key);
      if (hit) return { eco: hit.eco, name: hit.name, ply: hit.n };
    }
    return null;
  }

  function isReady() {
    return ready;
  }

  // tenta carregar imediatamente se openings-data.js já rodou
  loadFromInline();

  global.OpeningBook = { load, detect, isReady };
})(typeof window !== "undefined" ? window : globalThis);

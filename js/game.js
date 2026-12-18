import { getChess } from "./chess.js?v=20261128";

export function myColor(game, myName) {
  const me = (myName || "").trim().toLowerCase();
  if (!me) return null;
  if ((game.white || "").toLowerCase() === me) return "white";
  if ((game.black || "").toLowerCase() === me) return "black";
  return null;
}

export function getGameSans(game, cache) {
  if (!game) return [];
  if (cache && cache.has(game.id)) return cache.get(game.id);
  try {
    const chess = getChess();
    chess.load_pgn(game.pgn, { sloppy: true });
    const sans = chess.history();
    if (cache) cache.set(game.id, sans);
    return sans;
  } catch (_) {
    return [];
  }
}

export function gameSearchHay(g) {
  return [
    g.white,
    g.black,
    g.eco,
    g.opening,
    g.event,
    g.termination,
    String(g.number || ""),
  ]
    .join(" ")
    .toLowerCase();
}

export function buildPositions(pgn) {
  const chess = getChess();
  chess.load_pgn(pgn, { sloppy: true });
  const history = chess.history({ verbose: true });
  chess.reset();
  const list = [{ fen: chess.fen(), san: null, from: null, to: null, color: null }];
  for (const move of history) {
    chess.move(move);
    list.push({
      fen: chess.fen(),
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      uci: move.from + move.to + (move.promotion || ""),
    });
  }
  return list;
}

function labelWin(game) {
  const t = (game.termination || "").toLowerCase();
  if (t.includes("tempo") || t.includes("time")) return "Vitória Tempo";
  if (t.includes("mate") || t.includes("xeque")) return "Vitória Mate";
  if (t.includes("desist") || t.includes("resign")) return "Vitória";
  return "Vitória";
}

function labelLoss(game) {
  const t = (game.termination || "").toLowerCase();
  if (t.includes("tempo") || t.includes("time")) return "Derrota Tempo";
  if (t.includes("mate") || t.includes("xeque")) return "Derrota Mate";
  if (t.includes("desist") || t.includes("resign")) return "Derrota";
  return "Derrota";
}

export function outcomeForMe(game, myName) {
  const me = (myName || "").trim().toLowerCase();
  const result = game.result || "*";
  if (!me) return { kind: "unknown", label: result };
  const amWhite = (game.white || "").toLowerCase() === me;
  const amBlack = (game.black || "").toLowerCase() === me;
  if (!amWhite && !amBlack) return { kind: "unknown", label: result };

  if (result === "1/2-1/2") return { kind: "draw", label: "Empate" };
  if (result === "1-0") {
    return amWhite
      ? { kind: "win", label: labelWin(game) }
      : { kind: "loss", label: labelLoss(game) };
  }
  if (result === "0-1") {
    return amBlack
      ? { kind: "win", label: labelWin(game) }
      : { kind: "loss", label: labelLoss(game) };
  }
  return { kind: "unknown", label: result };
}

export function myOrientation(game, myName) {
  if (game.orientation === "white" || game.orientation === "black") return game.orientation;
  const me = (myName || "").trim().toLowerCase();
  if (me && (game.black || "").toLowerCase() === me) return "black";
  return "white";
}

export function enrichGameOpening(game) {
  if (!game || typeof OpeningBook === "undefined" || !OpeningBook.isReady()) return game;
  try {
    const chess = getChess();
    if (!chess.load_pgn(game.pgn, { sloppy: true })) return game;
    const hit = OpeningBook.detect(chess.history());
    if (hit) {
      game.eco = hit.eco;
      game.opening = hit.name;
      game.openingPly = hit.ply;
    } else {
      game.eco = game.eco || "";
      game.opening = game.opening || "";
      game.openingPly = game.openingPly || 0;
    }
  } catch (_) {}
  return game;
}

export function bindPlayer(getMyName) {
  return {
    myColor: (game) => myColor(game, getMyName()),
    outcomeForMe: (game) => outcomeForMe(game, getMyName()),
    myOrientation: (game) => myOrientation(game, getMyName()),
  };
}

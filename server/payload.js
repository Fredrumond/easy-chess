import { engineRow } from "./engine.js";
import { delimitPgn, extractSans } from "./pgn.js";

function asText(value) {
  return value == null ? "" : String(value).trim();
}

function eloOf(value) {
  const text = asText(value);
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? text : text;
}

export function focusSide(nick, white, black) {
  const me = asText(nick).toLowerCase();
  if (!me) return "both";
  if (asText(white).toLowerCase() === me) return "white";
  if (asText(black).toLowerCase() === me) return "black";
  return "both";
}

export function skillHint(whiteElo, blackElo) {
  if (eloOf(whiteElo) || eloOf(blackElo)) {
    return {
      level: "from-elo",
      whiteElo: eloOf(whiteElo),
      blackElo: eloOf(blackElo),
    };
  }
  return { level: "beginner-intermediate", whiteElo: null, blackElo: null };
}

export function buildLlmPayload({ game, nick, engine } = {}) {
  const pgn = asText(game?.pgn);
  const sans = extractSans(pgn);
  const moves = [];
  for (let i = 0; i < sans.length; i += 1) {
    const ply = i + 1;
    const row = engineRow(engine, ply) || {};
    moves.push({
      ply,
      played: sans[i],
      eval: row.wmate != null && row.wmate !== 0 ? `M${row.wmate}` : row.wcp,
      best: row.best || null,
      loss: row.loss ?? null,
      klass: row.klass || null,
    });
  }
  const start = engineRow(engine, 0) || {};
  return {
    focus: focusSide(nick, game?.white, game?.black),
    skill: skillHint(game?.whiteElo || game?.white_elo, game?.blackElo || game?.black_elo),
    opening: {
      eco: asText(game?.eco),
      name: asText(game?.opening),
    },
    startEval: start.wmate != null && start.wmate !== 0 ? `M${start.wmate}` : start.wcp ?? null,
    moves,
    pgn: delimitPgn(pgn),
  };
}

export function payloadContainsSecrets(payload, secrets) {
  const blob = JSON.stringify(payload);
  return secrets.some((secret) => secret && blob.includes(secret));
}

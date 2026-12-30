import { engineRow } from "./engine.js";
import { evalWords, gradesOf, selectMoments } from "./moments.js";
import { delimitPgn, endingOf, extractSans } from "./pgn.js";
import { moveLabel, sanToPt } from "../js/coach-moments.js";
import { gradeLabel } from "../js/report.js";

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
  const focus = focusSide(nick, game?.white, game?.black);
  const grades = gradesOf(sans, engine || {});
  const moves = [];
  for (let i = 0; i < sans.length; i += 1) {
    const ply = i + 1;
    const row = engineRow(engine, ply) || {};
    moves.push({
      move: moveLabel(ply, sans[i]),
      position: evalWords(row),
      grade: gradeLabel(grades[ply]) || null,
      best: row.best && row.best !== sans[i] ? sanToPt(row.best) : null,
    });
  }
  return {
    focus,
    skill: skillHint(game?.whiteElo || game?.white_elo, game?.blackElo || game?.black_elo),
    opening: {
      eco: asText(game?.eco),
      name: asText(game?.opening),
    },
    ending: endingOf(pgn),
    key_moments: selectMoments({ sans, engine: engine || {}, focus }),
    moves,
    pgn: delimitPgn(pgn),
  };
}

export function payloadContainsSecrets(payload, secrets) {
  const blob = JSON.stringify(payload);
  return secrets.some((secret) => secret && blob.includes(secret));
}

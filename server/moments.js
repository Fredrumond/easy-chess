import { createRequire } from "node:module";
import { moveLabel, sanToPt } from "../js/coach-moments.js";
import { whiteShare } from "../js/eval.js";
import { gradeAt, gradeLabel } from "../js/report.js";
import { engineRow } from "./engine.js";

const { Chess } = createRequire(import.meta.url)("../vendor/chess.min.js");

export const MAX_MOMENTS = 5;
const MIN_MOMENTS = 3;
const OWN_SIDE_WEIGHT = 1.5;
const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** Avaliação em palavras. O modelo não recebe centipawns, para não repeti-los no texto. */
export function evalWords(row) {
  if (!row) return "sem avaliação";
  if (row.terminal === "mate") return "xeque-mate";
  if (row.terminal === "draw") return "empate";
  if (row.wmate != null && row.wmate !== 0) {
    return `${row.wmate > 0 ? "brancas" : "pretas"} têm mate forçado em ${Math.abs(row.wmate)}`;
  }
  if (typeof row.wcp !== "number") return "sem avaliação";
  const size = Math.abs(row.wcp);
  const side = row.wcp > 0 ? "brancas" : "pretas";
  if (size < 50) return "posição equilibrada";
  if (size < 150) return `${side} um pouco melhor`;
  if (size < 300) return `${side} claramente melhor`;
  return `${side} com vantagem decisiva`;
}

function materialWords(fen) {
  let diff = 0;
  for (const ch of fen.split(" ")[0]) {
    const value = PIECE_VALUE[ch.toLowerCase()];
    if (value) diff += ch === ch.toLowerCase() ? -value : value;
  }
  if (!diff) return "material igual";
  const size = Math.abs(diff);
  return `${diff > 0 ? "brancas" : "pretas"} com material a mais, equivalente a ${size} ${size === 1 ? "peão" : "peões"}`;
}

function fensOf(sans) {
  const chess = new Chess();
  const fens = [chess.fen()];
  for (const san of sans) {
    if (!chess.move(san, { sloppy: true })) return null;
    fens.push(chess.fen());
  }
  return fens;
}

export function gradesOf(sans, engine) {
  const positions = [{}, ...sans.map((san, i) => ({ san, color: i % 2 ? "b" : "w" }))];
  return positions.map((_, ply) => gradeAt({ engine }, positions, ply));
}

function dropOf(engine, ply) {
  const before = engineRow(engine, ply - 1);
  const after = engineRow(engine, ply);
  if (typeof before?.wcp !== "number" || typeof after?.wcp !== "number") return 0;
  const drop = whiteShare(before.wcp) - whiteShare(after.wcp);
  return ply % 2 ? drop : -drop;
}

/** Os lances que mais mudaram a partida, em ordem. O motor escolhe; o modelo só explica. */
export function selectMoments({ sans, engine, focus = "both" }) {
  const grades = gradesOf(sans, engine);
  const weight = (ply) => {
    const own = focus === (ply % 2 ? "white" : "black");
    return dropOf(engine, ply) * (own ? OWN_SIDE_WEIGHT : 1);
  };
  const byWeight = (wanted) =>
    sans
      .map((_, i) => i + 1)
      .filter((ply) => wanted.includes(grades[ply]))
      .sort((a, b) => weight(b) - weight(a));
  let plies = byWeight(["erro", "grave"]).slice(0, MAX_MOMENTS);
  if (plies.length < MIN_MOMENTS) {
    plies = plies.concat(byWeight(["imprecisao"]).slice(0, MIN_MOMENTS - plies.length));
  }
  const fens = fensOf(sans);
  return plies
    .sort((a, b) => a - b)
    .map((ply) => {
      const row = engineRow(engine, ply) || {};
      const reply = engineRow(engine, ply + 1)?.best;
      return {
        ply,
        move: moveLabel(ply, sans[ply - 1]),
        played: sanToPt(sans[ply - 1]),
        side: ply % 2 ? "brancas" : "pretas",
        grade: gradeLabel(grades[ply]),
        before: evalWords(engineRow(engine, ply - 1)),
        after: evalWords(row),
        best: row.best ? sanToPt(row.best) : null,
        bestReply: reply ? sanToPt(reply) : null,
        nextPlayed: sans[ply] ? sanToPt(sans[ply]) : null,
        fenBefore: fens ? fens[ply - 1] : null,
        materialBefore: fens ? materialWords(fens[ply - 1]) : null,
        materialAfter: fens ? materialWords(fens[ply]) : null,
      };
    });
}

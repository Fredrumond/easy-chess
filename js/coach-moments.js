import { getChess } from "./chess.js?v=20261128";
import { gradeAt, gradeLabel } from "./report.js?v=20261219b";

const PIECE_PT = { N: "C", R: "T", Q: "D", K: "R", B: "B" };

/** SAN em inglês para a notação portuguesa (Nf3 → Cf3). Mantém + e #. */
export function sanToPt(san) {
  const text = String(san || "").trim();
  if (/^[O0]-[O0]/i.test(text)) return text;
  return text.replace(/^[NRQKB]/, (p) => PIECE_PT[p]).replace(/=([NRQB])/, (_, p) => "=" + PIECE_PT[p]);
}

/** Lance com a numeração da partida: 12. Cf3 ou 25... Te3. */
export function moveLabel(ply, san) {
  return `${Math.ceil(ply / 2)}${ply % 2 ? "." : "..."} ${sanToPt(san)}`;
}

function squaresOf(fen, san) {
  if (!san) return null;
  try {
    const chess = getChess();
    if (!chess.load(fen)) return null;
    const move = chess.move(san, { sloppy: true });
    return move ? { from: move.from, to: move.to } : null;
  } catch (_) {
    return null;
  }
}

/** Dados do diagrama de um momento: posição antes do lance, jogado e melhor. */
export function momentView(game, positions, ply) {
  const n = Number(ply);
  if (!Array.isArray(positions) || !Number.isInteger(n) || n < 1 || n >= positions.length) return null;
  const pos = positions[n];
  const fen = positions[n - 1].fen;
  const row = (game?.engine && game.engine[n]) || {};
  const grade = gradeAt(game || {}, positions, n);
  const played = { from: pos.from, to: pos.to };
  const isBest = Boolean(row.best) && row.best === pos.san;
  const best = isBest ? null : squaresOf(fen, row.best);
  return {
    ply: n,
    fen,
    label: moveLabel(n, pos.san),
    side: n % 2 ? "white" : "black",
    grade: grade || "",
    gradeLabel: gradeLabel(grade),
    playedSan: sanToPt(pos.san),
    bestSan: best ? sanToPt(row.best) : "",
    marks: isBest ? { good: played } : { bad: played, good: best },
  };
}

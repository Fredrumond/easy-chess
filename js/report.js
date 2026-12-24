import { escapeHtml } from "./util.js?v=20261128";
import { whiteShare } from "./eval.js?v=20261219";

/**
 * Relatório da partida: nota de cada lance, precisão de cada lado e gráfico.
 * A queda é medida em pontos de chance de vitória (0 a 100) de quem jogou.
 * Precisão no modelo do lichess: média ponderada pela volatilidade + média harmônica.
 */

export const GRADES = [
  { id: "livro", label: "Lance de livro", mark: "", icon: "≡" },
  { id: "melhor", label: "Melhor lance", mark: "★", icon: "★" },
  { id: "bom", label: "Bom lance", mark: "", icon: "✓" },
  { id: "imprecisao", label: "Imprecisão", mark: "?!", icon: "?!" },
  { id: "erro", label: "Erro", mark: "?", icon: "?" },
  { id: "grave", label: "Erro grave", mark: "??", icon: "??" },
];

const GRADE_BY_ID = Object.fromEntries(GRADES.map((g) => [g.id, g]));
const IMPRECISAO = 5;
const ERRO = 10;
const GRAVE = 20;

export function gradeLabel(id) {
  return GRADE_BY_ID[id] ? GRADE_BY_ID[id].label : "";
}

export function gradeMark(id) {
  return GRADE_BY_ID[id] ? GRADE_BY_ID[id].mark : "";
}

/** Último ply que ainda está numa abertura conhecida. */
export function bookPlyOf(positions) {
  if (positions._bookPly != null) return positions._bookPly;
  if (typeof OpeningBook === "undefined" || !OpeningBook.isReady()) return 0;
  const sans = positions.slice(1).map((p) => p.san);
  const hit = OpeningBook.detect(sans);
  positions._bookPly = hit ? hit.ply : 0;
  return positions._bookPly;
}

function moverIsWhite(positions, ply) {
  const pos = positions[ply];
  if (pos && pos.color) return pos.color === "w";
  return String(positions[ply - 1].fen).split(" ")[1] !== "b";
}

function hasEval(row) {
  return !!row && typeof row.wcp === "number";
}

/** Queda de chance de vitória de quem jogou o lance. null sem avaliação dos dois lados. */
function dropAt(game, positions, ply) {
  const rows = game.engine || {};
  const before = rows[ply - 1];
  const after = rows[ply];
  if (!hasEval(before) || !hasEval(after)) return null;
  const white = moverIsWhite(positions, ply);
  const wBefore = whiteShare(before.wcp);
  const wAfter = whiteShare(after.wcp);
  const drop = white ? wBefore - wAfter : wAfter - wBefore;
  if (after.best && after.played && after.best === after.played) return 0;
  return Math.max(0, drop);
}

/** Nota do lance no ply. null enquanto falta análise. */
export function gradeAt(game, positions, ply) {
  if (ply < 1 || ply >= positions.length) return null;
  const drop = dropAt(game, positions, ply);
  if (drop == null) return null;
  if (ply <= bookPlyOf(positions)) return "livro";
  const row = game.engine[ply];
  if (row.best && row.played && row.best === row.played) return "melhor";
  if (drop >= GRAVE) return "grave";
  if (drop >= ERRO) return "erro";
  if (drop >= IMPRECISAO) return "imprecisao";
  return "bom";
}

function moveAccuracy(drop) {
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669 + 1;
  return Math.max(0, Math.min(100, raw));
}

function stddev(list) {
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const v = list.reduce((a, b) => a + (b - mean) * (b - mean), 0) / list.length;
  return Math.sqrt(v);
}

/** Precisão de cada lado. Só conta quando todos os lances têm avaliação. */
function accuracies(game, positions) {
  const rows = game.engine || {};
  const n = positions.length - 1;
  if (n < 1) return null;
  const shares = [];
  for (let i = 0; i <= n; i++) {
    if (!hasEval(rows[i])) return null;
    shares.push(whiteShare(rows[i].wcp));
  }
  const size = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const weights = [];
  const first = shares.slice(0, size);
  for (let i = 0; i < Math.min(n, size - 2); i++) weights.push(Math.max(0.5, Math.min(12, stddev(first))));
  for (let start = 0; weights.length < n; start++) {
    const win = shares.slice(start, start + size);
    weights.push(Math.max(0.5, Math.min(12, stddev(win))));
  }
  const sides = { white: [], black: [] };
  for (let ply = 1; ply <= n; ply++) {
    const acc = moveAccuracy(dropAt(game, positions, ply) || 0);
    sides[moverIsWhite(positions, ply) ? "white" : "black"].push({ acc, w: weights[ply - 1] });
  }
  const out = {};
  for (const side of ["white", "black"]) {
    const list = sides[side];
    if (!list.length) {
      out[side] = null;
      continue;
    }
    const wsum = list.reduce((a, x) => a + x.w, 0);
    const weighted = list.reduce((a, x) => a + x.acc * x.w, 0) / wsum;
    const harmonic = list.length / list.reduce((a, x) => a + 1 / Math.max(1, x.acc), 0);
    out[side] = (weighted + harmonic) / 2;
  }
  return out;
}

function chartSvg(game, positions, current) {
  const rows = game.engine || {};
  const n = positions.length - 1;
  const W = 600;
  const H = 120;
  const x = (ply) => (n ? (ply / n) * W : 0);
  const y = (share) => H - (share / 100) * H;
  let area = "";
  let line = "";
  let dots = "";
  let last = null;
  for (let ply = 0; ply <= n; ply++) {
    const row = rows[ply];
    if (!hasEval(row)) continue;
    const share = whiteShare(row.wcp);
    const pt = `${x(ply).toFixed(1)},${y(share).toFixed(1)}`;
    if (!line) area = `${x(ply).toFixed(1)},${H} `;
    line += (line ? " " : "") + pt;
    area += pt + " ";
    last = ply;
    const grade = gradeAt(game, positions, ply);
    if (grade === "imprecisao" || grade === "erro" || grade === "grave") {
      dots += `<circle class="rep-dot ${grade}" cx="${x(ply).toFixed(1)}" cy="${y(share).toFixed(1)}" r="3.5"><title>${escapeHtml(
        `${Math.ceil(ply / 2)}${ply % 2 ? "." : "..."} ${positions[ply].san} · ${gradeLabel(grade)}`
      )}</title></circle>`;
    }
  }
  if (last != null) area += `${x(last).toFixed(1)},${H}`;
  const cursor = `<line class="rep-cursor" x1="${x(current).toFixed(1)}" x2="${x(current).toFixed(1)}" y1="0" y2="${H}" />`;
  return `<svg class="rep-chart" id="rep-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Gráfico de avaliação. Clique para ir ao lance.">
    <rect class="rep-bg" x="0" y="0" width="${W}" height="${H}" />
    ${area ? `<polygon class="rep-area" points="${area}" />` : ""}
    <line class="rep-mid" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" />
    ${line ? `<polyline class="rep-line" points="${line}" />` : ""}
    ${cursor}
    ${dots}
  </svg>`;
}

/** HTML do relatório. me: "white" | "black" | null. */
export function reportHtml(game, positions, current, me) {
  const n = positions.length - 1;
  if (n < 1) return "";
  const counts = { white: {}, black: {} };
  let graded = 0;
  for (let ply = 1; ply <= n; ply++) {
    const grade = gradeAt(game, positions, ply);
    if (!grade) continue;
    graded++;
    const side = moverIsWhite(positions, ply) ? "white" : "black";
    counts[side][grade] = (counts[side][grade] || 0) + 1;
  }
  if (!graded) return "";
  const acc = accuracies(game, positions);
  const pct = (side) => (acc && acc[side] != null ? `${acc[side].toFixed(1)}%` : "—");
  const name = (side) => {
    const raw = side === "white" ? game.white || "Brancas" : game.black || "Pretas";
    return `${escapeHtml(raw)}${me === side ? ` <span class="rep-me">você</span>` : ""}`;
  };
  const rowsHtml = GRADES.map((g) => {
    const w = counts.white[g.id] || 0;
    const b = counts.black[g.id] || 0;
    return `<tr class="rep-row ${g.id}">
      <td class="rep-w ${w ? "" : "zero"}">${w}</td>
      <td class="rep-label"><i class="rep-ico ${g.id}">${escapeHtml(g.icon)}</i>${escapeHtml(g.label)}</td>
      <td class="rep-b ${b ? "" : "zero"}">${b}</td>
    </tr>`;
  }).join("");
  const status =
    graded < n
      ? `<p class="rep-status">${graded} de ${n} lances analisados.</p>`
      : "";
  return `
    <div class="rep-summary">
      <table class="rep-table">
        <thead>
          <tr><th class="rep-w">${name("white")}</th><th></th><th class="rep-b">${name("black")}</th></tr>
          <tr class="rep-acc"><td class="rep-w ${me === "white" ? "mine" : ""}">${pct("white")}</td><td class="rep-label">Precisão</td><td class="rep-b ${me === "black" ? "mine" : ""}">${pct("black")}</td></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${status}
    </div>
    <div class="rep-chart-wrap">${chartSvg(game, positions, current)}</div>`;
}

/** Ply mais próximo do clique no gráfico. */
export function plyFromChartClick(svg, event, positions) {
  const rect = svg.getBoundingClientRect();
  const n = positions.length - 1;
  if (!rect.width || n < 1) return 0;
  const ratio = (event.clientX - rect.left) / rect.width;
  return Math.max(0, Math.min(n, Math.round(ratio * n)));
}

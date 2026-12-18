import { PIECES } from "./pieces.js?v=20261128";
export { PIECES };

export function squareColor(file, rank) {
  return (file + rank) % 2 === 0 ? "light" : "dark";
}

export function fenToBoard(fen) {
  const placement = fen.split(" ")[0];
  const rows = placement.split("/");
  const board = [];
  for (const row of rows) {
    const rank = [];
    for (const ch of row) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < Number(ch); i++) rank.push(null);
      } else {
        const color = ch === ch.toUpperCase() ? "w" : "b";
        rank.push(color + ch.toUpperCase());
      }
    }
    board.push(rank);
  }
  return board;
}

export function renderBoard(container, fen, highlight, orientation, marks) {
  const board = fenToBoard(fen);
  const files = "abcdefgh";
  const flipped = orientation === "black";
  let html = '<div class="board" aria-label="Tabuleiro">';

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const rr = flipped ? 7 - r : r;
      const ff = flipped ? 7 - f : f;
      const sq = files[ff] + (8 - rr);
      const piece = board[rr][ff];
      const bad = marks && marks.bad;
      const good = marks && marks.good;
      const isBad = bad && (sq === bad.from || sq === bad.to);
      const isGood = good && (sq === good.from || sq === good.to);
      const isLast = !isBad && !isGood && highlight && (sq === highlight.from || sq === highlight.to);
      const isSel = marks && marks.sel === sq;
      const isDot = marks && marks.dots && marks.dots.includes(sq);
      html += `<div class="sq ${squareColor(ff, 8 - rr)}${isLast ? " last" : ""}${isBad ? " mark-bad" : ""}${isGood ? " mark-good" : ""}${isSel ? " sel" : ""}${isDot ? (piece ? " dot capture" : " dot") : ""}" data-sq="${sq}">`;
      if (piece) html += `<span class="piece" aria-hidden="true">${PIECES[piece]}</span>`;
      if (f === 0) html += `<span class="coord rank">${8 - rr}</span>`;
      if (r === 7) html += `<span class="coord file">${files[ff]}</span>`;
      html += "</div>";
    }
  }
  html += "</div>";
  container.innerHTML = html;
}

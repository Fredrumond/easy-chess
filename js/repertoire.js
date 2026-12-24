import { listStudies, studiesVersion } from "./studies.js?v=20261128";

/**
 * Repertório: o livro que o explorador lê, montado a partir dos estudos.
 * Cada estudo tem cor, linha principal e variantes aceitas.
 * Em cada posição, o livro guarda os lances que mantêm a linha.
 * Lances em SAN, a partir da posição inicial. Um lance pode ser "SAN"
 * ou ["SAN", "comentário"].
 */

function sanOf(entry) {
  return Array.isArray(entry) ? entry[0] : entry;
}

function positionKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

function playLine(id, label, moves) {
  const chess = new Chess();
  const played = [];
  for (const entry of moves) {
    const san = sanOf(entry);
    const res = chess.move(san);
    if (!res) {
      throw new Error(`Repertório ${id}, ${label}: lance ilegal "${san}" depois de ${played.join(" ")}`);
    }
    played.push(res.san);
  }
  return played;
}

function isMyTurn(color, fen) {
  const turn = String(fen || "").split(" ")[1];
  return color === "black" ? turn === "b" : turn === "w";
}

function build(raw) {
  const main = playLine(raw.id, "linha principal", raw.main);
  const variants = (raw.variants || []).map((variant) => playLine(raw.id, variant.id, variant.moves));
  const book = new Map();

  function walk(played, onMain) {
    const board = new Chess();
    for (const san of played) {
      const fen = board.fen();
      const key = positionKey(fen);
      const mine = isMyTurn(raw.color, fen);
      let slot = book.get(key);
      if (!slot) {
        slot = { fen, key, mine, accepted: [san], move: san };
        book.set(key, slot);
      } else if (!slot.accepted.includes(san)) {
        slot.accepted.push(san);
      }
      if (onMain) {
        slot.move = san;
        slot.accepted = [san, ...slot.accepted.filter((item) => item !== san)];
      }
      board.move(san);
    }
  }

  walk(main, true);
  variants.forEach((moves) => walk(moves, false));

  return {
    id: raw.id,
    name: raw.name || raw.id,
    color: raw.color,
    book,
  };
}

let cache = null;
let cacheVersion = -1;

function repertoire() {
  if (cache && cacheVersion === studiesVersion()) return cache;
  cache = [];
  cacheVersion = studiesVersion();
  if (typeof Chess === "undefined") return cache;
  for (const study of listStudies()) {
    const [main, ...rest] = study.lines;
    if (!main || !main.length) continue;
    const raw = {
      id: study.id,
      name: study.name,
      color: study.color,
      main,
      variants: rest.map((moves, i) => ({ id: `variante ${i + 2}`, moves })),
    };
    try {
      cache.push(build(raw));
    } catch (err) {
      console.error("repertório", err);
    }
  }
  return cache;
}

export function listRepertoire() {
  return repertoire().slice();
}

/**
 * Posições do livro dessa cor. Cada item é { rep, slot }.
 * Vazio se nenhuma linha dessa cor contém o FEN.
 */
function booksForColor(color, fen) {
  const key = positionKey(fen);
  const hits = [];
  for (const rep of repertoire()) {
    if (rep.color !== color) continue;
    const slot = rep.book.get(key);
    if (slot) hits.push({ rep, slot });
  }
  return hits;
}

/**
 * Une as linhas dessa cor na posição.
 * accepted: lances que mantêm alguma linha. lines: nomes que aceitam cada lance.
 * move: lance da linha principal, só quando todas as linhas concordam.
 * null se a posição não está no repertório dessa cor.
 */
export function bookForColor(color, fen) {
  const hits = booksForColor(color, fen);
  if (!hits.length) return null;
  const accepted = [];
  const lines = new Map();
  const mainMoves = [];
  for (const { rep, slot } of hits) {
    if (slot.move && !mainMoves.includes(slot.move)) mainMoves.push(slot.move);
    for (const san of slot.accepted) {
      let names = lines.get(san);
      if (!names) {
        names = [];
        lines.set(san, names);
        accepted.push(san);
      }
      if (!names.includes(rep.name)) names.push(rep.name);
    }
  }
  return {
    names: hits.map((hit) => hit.rep.name),
    fen: hits[0].slot.fen,
    mine: hits[0].slot.mine,
    accepted,
    lines,
    move: mainMoves.length === 1 ? mainMoves[0] : null,
  };
}

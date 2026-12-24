/**
 * Estudos de repertório.
 * Um estudo tem cor, linhas (a primeira é a principal) e notas por posição.
 * Cada linha é uma lista de lances em SAN a partir da posição inicial.
 * As notas usam a chave da posição (FEN sem os contadores), então valem em transposições.
 */

const STORAGE_KEY = "easy_chess_studies_v1";

let studies = load();
let version = 0;

function clean(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lines = (Array.isArray(raw.lines) ? raw.lines : [])
    .filter((line) => Array.isArray(line) && line.length)
    .map((line) => line.map(String));
  const notes = {};
  if (raw.notes && typeof raw.notes === "object") {
    for (const [key, text] of Object.entries(raw.notes)) {
      if (typeof text === "string" && text.trim()) notes[key] = text;
    }
  }
  return {
    id: String(raw.id || newId()),
    name: String(raw.name || "Estudo"),
    color: raw.color === "black" ? "black" : "white",
    lines: lines.length ? lines : [[]],
    notes,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(data) ? data.map(clean).filter(Boolean) : [];
  } catch (_) {
    return [];
  }
}

function save() {
  version++;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(studies));
  } catch (err) {
    console.error("estudos", err);
  }
}

function newId() {
  return `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function positionKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

export function studiesVersion() {
  return version;
}

export function listStudies() {
  return studies.slice();
}

export function getStudy(id) {
  return studies.find((study) => study.id === id) || null;
}

export function createStudy({ name, color, moves }) {
  const study = {
    id: newId(),
    name: String(name || "Estudo"),
    color: color === "black" ? "black" : "white",
    lines: [Array.isArray(moves) ? moves.map(String) : []],
    notes: {},
    createdAt: new Date().toISOString(),
  };
  studies.push(study);
  save();
  return study;
}

/** Aplica fn no estudo e salva. */
export function updateStudy(id, fn) {
  const study = getStudy(id);
  if (!study) return null;
  fn(study);
  save();
  return study;
}

export function deleteStudy(id) {
  studies = studies.filter((study) => study.id !== id);
  save();
}

export function replaceStudies(list) {
  studies = (Array.isArray(list) ? list : []).map(clean).filter(Boolean);
  save();
}

export function setNote(id, fen, text) {
  updateStudy(id, (study) => {
    const key = positionKey(fen);
    if (String(text || "").trim()) study.notes[key] = text;
    else delete study.notes[key];
  });
}

/** Notas dos estudos dessa cor na posição. Cada item é { study, text }. */
export function notesAt(color, fen) {
  const key = positionKey(fen);
  const hits = [];
  for (const study of studies) {
    if (study.color !== color) continue;
    const text = study.notes[key];
    if (text) hits.push({ study, text });
  }
  return hits;
}

function startsWith(line, prefix) {
  if (prefix.length > line.length) return false;
  for (let i = 0; i < prefix.length; i++) if (line[i] !== prefix[i]) return false;
  return true;
}

/** Lances seguintes ao caminho, na ordem das linhas (o primeiro é o da linha mais alta). */
export function nextMoves(study, path) {
  const out = [];
  for (const line of study.lines) {
    if (line.length > path.length && startsWith(line, path)) {
      const san = line[path.length];
      if (!out.includes(san)) out.push(san);
    }
  }
  return out;
}

/**
 * Coloca o lance no estudo depois do caminho.
 * Se a linha já existe, nada muda. Se o caminho é o fim de uma linha, ela cresce.
 * Senão nasce uma variante nova.
 */
export function addMove(study, path, san) {
  const next = [...path, san];
  if (study.lines.some((line) => startsWith(line, next))) return false;
  const leaf = study.lines.find((line) => line.length === path.length && startsWith(line, path));
  if (leaf) leaf.push(san);
  else study.lines.push(next);
  return true;
}

/** Junta linhas que viraram prefixo de outra e tira as vazias, mantendo a ordem. */
function normalizeLines(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.length) continue;
    if (out.some((kept) => startsWith(kept, line))) continue;
    const covered = out.findIndex((kept) => startsWith(line, kept));
    if (covered >= 0) {
      out[covered] = line;
      for (let i = out.length - 1; i > covered; i--) if (startsWith(line, out[i])) out.splice(i, 1);
    } else {
      out.push(line);
    }
  }
  return out;
}

/** Apaga o último lance do caminho e tudo o que vem depois dele. */
export function cutAt(study, path) {
  if (!path.length) return;
  const keep = path.length - 1;
  const lines = study.lines.map((line) => (startsWith(line, path) ? line.slice(0, keep) : line));
  const normalized = normalizeLines(lines);
  study.lines = normalized.length ? normalized : [[]];
}

/** Sobe para o topo a primeira linha que passa pelo caminho. */
export function promote(study, path) {
  const index = study.lines.findIndex((line) => startsWith(line, path));
  if (index <= 0) return;
  const [line] = study.lines.splice(index, 1);
  study.lines.unshift(line);
}

/** Primeiro caminho, nas linhas do estudo, que chega na posição. */
export function pathToPosition(study, fen) {
  if (typeof Chess === "undefined") return null;
  const key = positionKey(fen);
  for (const line of study.lines) {
    const chess = new Chess();
    if (positionKey(chess.fen()) === key) return [];
    for (let i = 0; i < line.length; i++) {
      if (!chess.move(line[i])) break;
      if (positionKey(chess.fen()) === key) return line.slice(0, i + 1);
    }
  }
  return null;
}

/** Estudo dessa cor que contém a posição, com o caminho até ela. */
export function findStudyWithPosition(color, fen) {
  for (const study of studies) {
    if (study.color !== color) continue;
    const path = pathToPosition(study, fen);
    if (path) return { study, path };
  }
  return null;
}

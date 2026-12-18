import { getChess } from "./chess.js?v=20261128";

export const PATTERNS = [
  { id: "padrao", label: "Padrão" },
  { id: "ideia", label: "Ideia" },
  { id: "erro", label: "Erro" },
  { id: "critico", label: "Crítico" },
  { id: "ok", label: "Ok" },
];

export const PATTERN_NAG = {
  ok: "$1", // !
  erro: "$2", // ?
  critico: "$4", // ??
  ideia: "$5", // !?
};

export const PATTERN_COMMENT = {
  padrao: "padrão",
  ideia: "ideia",
  erro: "erro",
  critico: "crítico",
  ok: "ok",
};

export function normalizeAnchor(raw) {
  if (!raw || typeof raw !== "object") return null;
  const t = raw.t == null ? null : Number(raw.t);
  const keys = Array.isArray(raw.keys) ? raw.keys.filter((k) => typeof k === "string" && k) : [];
  const undated = Array.isArray(raw.undated) ? raw.undated.filter((k) => typeof k === "string" && k) : [];
  if (t != null && !Number.isFinite(t)) return null;
  if (t == null && !keys.length && !undated.length) return null;
  return { t, keys, undated };
}

export function playedAtFromParts(date, end) {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})/.exec(date || "");
  if (!match || match[1] === "????") return null;
  const time = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(end || "");
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    time ? Number(time[1]) : 0,
    time ? Number(time[2]) : 0,
    time ? Number(time[3] || 0) : 0
  );
}

export function momentEnd(headers) {
  return headers.EndTime || headers.UTCTime || headers.StartTime || "";
}

export function canonicalGame(headers) {
  return {
    White: headers.White || "Brancas",
    Black: headers.Black || "Pretas",
    Result: headers.Result || "*",
    Date: headers.Date || "",
    EndTime: headers.EndTime || headers.UTCTime || "",
    TimeControl: headers.TimeControl || "",
  };
}

export function gameFingerprint(canon, sans) {
  const raw = [
    canon.White,
    canon.Black,
    canon.Result,
    canon.Date,
    canon.EndTime,
    canon.TimeControl,
    (sans || []).join(" "),
  ]
    .join("\n")
    .toLowerCase();
  let h1 = 2166136261;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c;
    h2 = Math.imul(h2, 16777619);
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
}

export function fingerprintStoredGame(game) {
  let sans = [];
  try {
    const chess = getChess();
    if (chess.load_pgn(game.pgn, { sloppy: true })) sans = chess.history();
  } catch (_) {}
  return gameFingerprint(
    {
      White: game.white || "",
      Black: game.black || "",
      Result: game.result || "",
      Date: game.date || "",
      EndTime: game.endTime || "",
      TimeControl: game.timeControl || "",
    },
    sans
  );
}

export function splitPgnGames(text) {
  const normalized = String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
  if (!normalized) return [];
  return normalized.split(/\n(?=\[Event\b)/).map((p) => p.trim()).filter(Boolean);
}

export function parseHeaders(pgn) {
  const headers = {};
  const re = /\[(\w+)\s+"([^"]*)"\]/g;
  let m;
  while ((m = re.exec(pgn)) !== null) headers[m[1]] = m[2];
  return headers;
}

export function gameToAnnotatedPgn(game) {
  const chess = getChess();
  chess.load_pgn(game.pgn, { sloppy: true });
  const history = chess.history({ verbose: true });
  chess.reset();

  const headers = {
    Event: game.event || "Easy Chess",
    Site: "Easy Chess",
    Date: game.date || "????.??.??",
    Round: "-",
    White: game.white || "?",
    Black: game.black || "?",
    Result: game.result || "*",
  };
  if (game.eco) headers.ECO = game.eco;
  if (game.opening) headers.Opening = game.opening;
  if (game.whiteElo) headers.WhiteElo = game.whiteElo;
  if (game.blackElo) headers.BlackElo = game.blackElo;
  if (game.termination) headers.Termination = game.termination;

  let body = "";
  history.forEach((move, idx) => {
    const ply = idx + 1;
    if (ply % 2 === 1) body += `${Math.ceil(ply / 2)}. `;
    body += move.san;
    const pat = game.patterns && game.patterns[ply];
    if (pat && PATTERN_NAG[pat]) body += ` ${PATTERN_NAG[pat]}`;
    if (pat && PATTERN_COMMENT[pat]) body += ` {${PATTERN_COMMENT[pat]}}`;
    body += " ";
    chess.move(move);
  });
  body += game.result || "*";

  const headerBlock = Object.entries(headers)
    .map(([k, v]) => `[${k} "${String(v).replace(/"/g, "")}"]`)
    .join("\n");
  return `${headerBlock}\n\n${body.trim()}\n`;
}

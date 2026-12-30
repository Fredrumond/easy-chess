const RESULT_RE = /^(1-0|0-1|1\/2-1\/2|\*)$/;

export function extractSans(pgn) {
  let text = String(pgn || "");
  text = text.replace(/\[[^\]]*\]/g, " ");
  text = text.replace(/\{[^}]*\}/g, " ");
  text = text.replace(/;.*$/gm, " ");
  for (let i = 0; i < 8; i += 1) {
    const next = text.replace(/\([^()]*\)/g, " ");
    if (next === text) break;
    text = next;
  }
  text = text.replace(/\d+\.(\.\.)?/g, " ");
  text = text.replace(/\$\d+/g, " ");
  return text
    .trim()
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token && !RESULT_RE.test(token));
}

export function plyCountOf(pgn) {
  return extractSans(pgn).length + 1;
}

// Termination, Link e afins trazem o nick dos jogadores: só estes cabeçalhos saem do serviço.
const SAFE_HEADERS = new Set(["White", "Black", "Result", "WhiteElo", "BlackElo", "ECO", "TimeControl"]);

export function endingOf(pgn) {
  const text = /\[Termination\s+"([^"]*)"\]/i.exec(String(pgn || ""))?.[1] || "";
  if (/checkmate|xeque-?mate/i.test(text)) return "xeque-mate";
  if (/resign|desist|abandon/i.test(text)) return "desistência";
  if (/\btime\b|tempo/i.test(text)) return "tempo esgotado";
  return null;
}

export function anonymizePgn(pgn) {
  return String(pgn || "")
    .replace(/^\s*\[(\w+)\s+"[^"]*"\][ \t]*\r?\n?/gm, (line, name) => (SAFE_HEADERS.has(name) ? line : ""))
    .replace(/(\[White\s+")[^"]*("\])/i, "$1Brancas$2")
    .replace(/(\[Black\s+")[^"]*("\])/i, "$1Pretas$2");
}

export function delimitPgn(pgn) {
  return `<<<PGN_DATA\n${anonymizePgn(pgn)}\nPGN_DATA`;
}

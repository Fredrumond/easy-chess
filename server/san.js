import { extractSans } from "./pgn.js";

const CASTLE_LONG = /^(o-o-o|0-0-0)$/i;
const CASTLE_SHORT = /^(o-o|0-0)$/i;
const EN_TO_PT = { N: "C", R: "T", Q: "D", K: "R" };

export function stripSanMarks(san) {
  return String(san || "")
    .trim()
    .replace(/[+#?!]+$/g, "")
    .replace(/!+/g, "")
    .replace(/\?+/g, "");
}

export function toPortugueseSan(englishSan) {
  let san = stripSanMarks(englishSan);
  if (CASTLE_LONG.test(san)) return "O-O-O";
  if (CASTLE_SHORT.test(san)) return "O-O";
  san = san.replace(/=Q/gi, "=D").replace(/=R/gi, "=T").replace(/=N/gi, "=C");
  const first = san.charAt(0);
  if (EN_TO_PT[first]) return EN_TO_PT[first] + san.slice(1);
  return san;
}

export function sansEquivalent(cited, englishSan) {
  const a = stripSanMarks(cited).toLowerCase();
  const b = stripSanMarks(englishSan).toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (CASTLE_LONG.test(a) && CASTLE_LONG.test(b)) return true;
  if (CASTLE_SHORT.test(a) && CASTLE_SHORT.test(b) && !CASTLE_LONG.test(a) && !CASTLE_LONG.test(b)) {
    return true;
  }
  return a === toPortugueseSan(englishSan).toLowerCase();
}

export function moveAtPly(pgn, ply) {
  const sans = extractSans(pgn);
  const index = Number(ply) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= sans.length) return null;
  return sans[index];
}

export function collectCitedMoves(modelJson) {
  const cited = [];
  const moments = [
    ...(Array.isArray(modelJson?.critical_moments) ? modelJson.critical_moments : []),
    ...(Array.isArray(modelJson?.criticalMoments) ? modelJson.criticalMoments : []),
  ];
  for (const moment of moments) {
    if (!moment || typeof moment !== "object") continue;
    cited.push({
      ply: moment.ply,
      played: moment.played,
    });
  }
  return cited;
}

export function validateCitedMoves(pgn, modelJson) {
  const sans = extractSans(pgn);
  const cited = collectCitedMoves(modelJson);
  for (const item of cited) {
    const ply = Number(item.ply);
    if (!Number.isInteger(ply) || ply < 1 || ply > sans.length) return false;
    const english = sans[ply - 1];
    if (!item.played) continue;
    if (!sansEquivalent(item.played, english)) return false;
  }
  return true;
}

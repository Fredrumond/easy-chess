const API = "https://api.chess.com/pub";

const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function parseArchiveUrl(url) {
  const match = /\/games\/(\d{4})\/(\d{2})\/?$/.exec(url || "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month, url };
}

/** True when every game that ended in this month is older than `timestamp`. */
export function monthEndsBefore(year, month, timestamp) {
  return Date.UTC(year, month, 0, 23, 59, 59, 999) < timestamp;
}

export function monthLabel(year, month) {
  return `${MONTHS_PT[month - 1] || month} de ${year}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchChessComJson(url, signal) {
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (signal?.aborted) throw abortError();
    if (attempt) await sleep(600 * attempt);
    let response;
    try {
      response = await fetch(url, { signal });
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      lastError = new Error("Sem conexão com o Chess.com.");
      continue;
    }
    if (response.status === 429) {
      const wait = Number(response.headers.get("Retry-After"));
      lastError = new Error("O Chess.com pediu para esperar. Tente de novo em instantes.");
      await sleep(Number.isFinite(wait) && wait > 0 ? wait * 1000 : 900 * (attempt + 1));
      continue;
    }
    if (response.status === 404) throw new Error("Esse nick não existe no Chess.com.");
    if (!response.ok) {
      lastError = new Error(`O Chess.com respondeu ${response.status}.`);
      if (response.status >= 500) continue;
      throw lastError;
    }
    return response.json();
  }
  throw lastError || new Error("Não foi possível falar com o Chess.com.");
}

export async function listArchives(username, signal) {
  const data = await fetchChessComJson(
    `${API}/player/${encodeURIComponent(username)}/games/archives`,
    signal
  );
  return (Array.isArray(data.archives) ? data.archives : [])
    .map(parseArchiveUrl)
    .filter(Boolean)
    .sort((a, b) => a.year - b.year || a.month - b.month);
}

export async function listMonthGames(url, signal) {
  const data = await fetchChessComJson(url, signal);
  return Array.isArray(data.games) ? data.games : [];
}

export function standardPgns(games) {
  const pgns = [];
  let variants = 0;
  for (const game of games || []) {
    if (game.rules && game.rules !== "chess") {
      variants++;
      continue;
    }
    const pgn = String(game.pgn || "").trim();
    if (pgn) pgns.push(pgn);
  }
  return { pgns, variants };
}

function abortError() {
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

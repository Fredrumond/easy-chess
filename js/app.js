import { uid, escapeHtml, formatDate, readFileAsText } from "./util.js?v=20261128";
import { getChess } from "./chess.js?v=20261128";
import {
  canonicalGame,
  gameFingerprint,
  fingerprintStoredGame,
  splitPgnGames,
  parseHeaders,
  gameToAnnotatedPgn,
} from "./pgn.js?v=20261219";
import {
  getGameSans as sansOfGame,
  gameSearchHay,
  buildPositions,
  enrichGameOpening,
  bindPlayer,
} from "./game.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import { createFeedback } from "./ui.js?v=20261224b";
import { normUci, toWhite, whiteShare, uciToSan, terminalResult, formatEval } from "./eval.js?v=20261219";
import { gradeAt, gradeLabel, gradeMark, reportHtml, plyFromChartClick } from "./report.js?v=20261219b";
import { createStatsPage } from "./stats.js?v=20261230d";
import { createExplorerPage } from "./explorer.js?v=20261230e";
import { createStudyPage } from "./study.js?v=20261230b";
import { createCompare } from "./compare.js?v=20261219";
import { createHomePage } from "./home.js?v=20261230d";
import { createNav } from "./nav.js?v=20261128";
import { createAuth } from "./auth.js?v=20261230b";
import { supabaseUrl, supabasePublishableKey } from "./auth-config.js?v=20261226c";
import { createAccountPage } from "./account.js?v=20261230c";
import { createCloudCoach } from "./cloud-coach.js?v=20261230";
import { coachApiUrl } from "./coach-config.js?v=20261230n";
import { createCoach, isGameEngineComplete, COACH_MESSAGES } from "./coach.js?v=20261230b";
import { momentView } from "./coach-moments.js?v=20261230";
import { createCoachPanel } from "./coach-panel.js?v=20261230c";
import { createAccountSession, gamesGateHtml, persistGameAnalysis } from "./account-session.js?v=20261230f";
import {
  createCloudGames,
  commitNewAccountGames,
  isDuplicateFingerprint,
} from "./cloud-games.js?v=20261230d";
import { createCloudPrefs } from "./cloud-prefs.js?v=20261230";
import { createCloudStudies } from "./cloud-studies.js?v=20261230";
import { createAccountStudies } from "./account-studies.js?v=20261230b";
import {
  listArchives,
  listMonthGames,
  monthLabel,
  standardPgns,
} from "./chesscom.js?v=20261128";


const els = {
  exportPgnBtn: document.getElementById("btn-export-pgn"),
  compareBtn: document.getElementById("btn-compare"),
  selectAllBtn: document.getElementById("btn-select-all"),
  selectNoneBtn: document.getElementById("btn-select-none"),
  fileInput: document.getElementById("file-input"),
  myName: document.getElementById("my-name"),
  syncBtn: document.getElementById("btn-sync-chesscom"),
  syncStatus: document.getElementById("sync-status"),
  lastChessComSync: document.getElementById("last-chesscom-sync"),
  list: document.getElementById("game-list"),
  count: document.getElementById("game-count"),
  workspace: document.getElementById("workspace"),
  toast: document.getElementById("toast"),
  banner: document.getElementById("status-banner"),
  filterText: document.getElementById("filter-text"),
  filterMoves: document.getElementById("filter-moves"),
  filterMovesHint: document.getElementById("filter-moves-hint"),
  filterColor: document.getElementById("filter-color"),
  filterResult: document.getElementById("filter-result"),
  filterDateFrom: document.getElementById("filter-date-from"),
  filterDateTo: document.getElementById("filter-date-to"),
  filterOpening: document.getElementById("filter-opening"),
  filterDiverge: document.getElementById("filter-diverge"),
  filtersBadge: document.getElementById("filters-badge"),
  filtersReveal: document.getElementById("btn-filters-reveal"),
  filtersRevealLabel: document.getElementById("filters-reveal-label"),
  filtersRevealBadge: document.getElementById("filters-reveal-badge"),
  gamesLayout: document.getElementById("games-layout"),
};

const { showToast, showBanner, setBanner } = createFeedback(els);

const auth = createAuth({
  supabaseUrl,
  supabasePublishableKey,
  createClient: globalThis.supabase?.createClient,
});
const cloudGames = createCloudGames({
  getClient: () => auth.getClient(),
});
const cloudPrefs = createCloudPrefs({
  getClient: () => auth.getClient(),
});
const accountSession = createAccountSession({
  listGames: () => cloudGames.listGames(),
  getPrefs: () => cloudPrefs.getPrefs(),
  upsertPrefs: (prefs) => cloudPrefs.upsertPrefs(prefs),
});
const cloudStudies = createCloudStudies({
  getClient: () => auth.getClient(),
});
const cloudCoach = createCloudCoach({
  getClient: () => auth.getClient(),
});
const coach = createCoach({
  apiUrl: coachApiUrl,
  getCoachAnalysis: (fingerprint) => cloudCoach.getCoachAnalysis(fingerprint),
  getAccessToken: () => auth.getAccessToken(),
});
const coachPanel = createCoachPanel({
  coach,
  apiUrl: coachApiUrl,
  escapeHtml,
  isEngineComplete: isGameEngineComplete,
  messages: COACH_MESSAGES,
  momentAt: momentView,
  confirmRegenerate: () => confirm("Gerar a análise de novo? A nova substitui a atual."),
  renderBoard,
  orientationOf: (game) => myOrientation(game),
  openPly(ply) {
    goToPly(ply);
    document.getElementById("board")?.scrollIntoView({ block: "center" });
  },
});
const accountStudies = createAccountStudies({
  listStudies: () => cloudStudies.listStudies(),
  upsertStudy: (study) => cloudStudies.upsertStudy(study),
  deleteStudy: (id) => cloudStudies.deleteStudy(id),
});


let filters = {
  text: "",
  moves: "",
  movePattern: null,
  color: "all",
  result: "all",
  dateFrom: "",
  dateTo: "",
  opening: "all",
  diverge: "all",
};
const sansCache = new Map(); // gameId -> string[]
let divergeInfoCache = new Map(); // gameId -> info|null for current peer group

let games = [];
let myName = "";
const { myColor, outcomeForMe, myOrientation } = bindPlayer(() => myName);
let compareMoveCount = 10; // quantos lances completos (1. e4 e5 = 1)
let compareLockstep = true; // mover todas juntas
let lastChessComSyncAt = null;

let selectedId = games[0]?.id ?? null;
let compareIds = new Set();
let mode = "view"; // view | compare
let compareFiltersOpen = false;
let compareListOpen = false;
let plyIndex = 0;
let positions = [];
let lastMove = null;

els.myName.value = myName;

function applySessionPrefs(prefs) {
  const next = prefs && typeof prefs === "object" ? prefs : {};
  myName = typeof next.nick === "string" ? next.nick.trim() : "";
  lastChessComSyncAt = typeof next.lastChessComSyncAt === "string" ? next.lastChessComSyncAt : null;
  compareMoveCount = Number(next.compareMoveCount) > 0 ? Number(next.compareMoveCount) : 10;
  compareLockstep = next.compareLockstep !== false;
  if (els.myName) els.myName.value = myName;
  paintLastChessComSync();
}

async function persistPrefs() {
  if (!auth.getSession()?.userId) return { ok: false };
  const result = await accountSession.savePrefs({
    nick: myName,
    lastChessComSyncAt,
    compareMoveCount,
    compareLockstep,
  });
  if (!result?.ok) showToast(result?.message || "Não foi possível guardar as preferências da conta. Tente de novo.", true);
  return result;
}

async function persistAnalysis(game) {
  if (!auth.getSession()?.userId || !game) return { ok: false };
  const result = await persistGameAnalysis(game, (payload) => cloudGames.saveGameAnalysis(payload));
  if (!result?.ok) showToast(result?.message || "Não foi possível guardar a análise na conta. Tente de novo.", true);
  return result;
}

function persist() {
  void persistPrefs();
}

function formatLastChessComSyncAt(iso) {
  if (typeof iso !== "string") return "Ainda não sincronizou com o Chess.com";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "Ainda não sincronizou com o Chess.com";
  const day = date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time}`.replace(/,/g, "");
}

function paintLastChessComSync() {
  if (!els.lastChessComSync) return;
  els.lastChessComSync.textContent = formatLastChessComSyncAt(lastChessComSyncAt);
}

function markChessComSynced() {
  lastChessComSyncAt = new Date().toISOString();
  persist();
  paintLastChessComSync();
  if (page === "home") homePage.render();
}

function unmatchedCount(list = games) {
  if (!myName) return list.length;
  return list.filter((game) => !myColor(game)).length;
}

function nickBannerHtml() {
  if (!games.length) return "";
  if (!myName) {
    return `Informe o seu nick em <a href="#/dados">Dados</a>. Sem ele, vitória e a sua cor não batem com o PGN.`;
  }
  const miss = unmatchedCount();
  if (!miss) return "";
  const who = escapeHtml(myName);
  if (miss === games.length) {
    return `Nenhuma partida tem o nick “${who}”. Confira o nome como aparece no PGN, em <a href="#/dados">Dados</a>.`;
  }
  return `${miss} ${miss === 1 ? "partida não tem" : "partidas não têm"} o nick “${who}”. Ajuste em <a href="#/dados">Dados</a>.`;
}

function paintNickHint() {
  const el = document.getElementById("nick-hint");
  if (!el) return;
  if (!games.length) {
    el.textContent = myName
      ? ""
      : "Vazio no primeiro uso. Preencha com o nome como aparece no PGN.";
    return;
  }
  if (!myName) {
    el.textContent = "Sem nick, as partidas ficam sem vitória nem cor.";
    return;
  }
  const miss = unmatchedCount();
  if (!miss) {
    el.textContent =
      games.length === 1 ? "A partida tem esse nick." : `As ${games.length} partidas têm esse nick.`;
    return;
  }
  el.textContent =
    miss === games.length
      ? "Esse nick não aparece em nenhuma partida."
      : `${miss} ${miss === 1 ? "partida não tem" : "partidas não têm"} esse nick.`;
}

function paintNickBanner() {
  setBanner(nickBannerHtml());
  paintNickHint();
}

function nickMismatchNote(added) {
  if (!added) return "";
  if (!myName) return "Defina o seu nick em Dados para o PGN bater.";
  const miss = unmatchedCount(games.slice(0, added));
  if (!miss) return "";
  if (miss === added) return `O nick “${myName}” não aparece nessas partidas.`;
  return `${miss} das novas não têm o nick “${myName}”.`;
}

function getGameSans(game) {
  return sansOfGame(game, sansCache);
}


async function importPgnText(text, sourceName, stopOnError = true) {
  const userId = auth.getSession()?.userId;
  if (!userId) {
    return { added: 0, failed: 0, skipped: 0, refused: true };
  }
  const chunks = splitPgnGames(text);
  let failed = 0;
  let skipped = 0;
  const known = accountSession.knownFingerprints();
  const batch = [];

  for (const pgn of chunks) {
    try {
      const chess = getChess();
      if (!chess.load_pgn(pgn, { sloppy: true })) {
        failed++;
        continue;
      }
      const headers = Object.assign({}, parseHeaders(pgn), chess.header());
      const canon = canonicalGame(headers);
      const storedPgn = chess.pgn();
      let sans = chess.history();
      try {
        const replay = getChess();
        if (replay.load_pgn(storedPgn, { sloppy: true })) sans = replay.history();
      } catch (_) {}
      const key = gameFingerprint(canon, sans);
      if (isDuplicateFingerprint(key, known)) {
        skipped++;
        continue;
      }
      known.add(key);
      const game = {
        id: uid(),
        pgn: storedPgn,
        white: canon.White,
        black: canon.Black,
        result: canon.Result,
        date: canon.Date,
        event: headers.Event || "",
        whiteElo: headers.WhiteElo || "",
        blackElo: headers.BlackElo || "",
        termination: headers.Termination || "",
        source: sourceName || "",
        fingerprint: key,
        importedAt: new Date().toISOString(),
        patterns: {},
        orientation: null,
        eco: headers.ECO || "",
        opening: headers.Opening || "",
        openingPly: 0,
        timeControl: canon.TimeControl,
        endTime: canon.EndTime,
      };
      enrichGameOpening(game);
      batch.push(game);
    } catch (err) {
      console.error(err);
      failed++;
      if (stopOnError) throw err;
    }
  }

  if (!batch.length) return { added: 0, failed, skipped };

  const committed = await commitNewAccountGames({
    games: batch,
    upsertGames: (list) => cloudGames.upsertGames(list),
    knownFingerprints: accountSession.knownFingerprints(),
    userId,
  });
  if (!committed.ok) {
    return { added: 0, failed, skipped, error: committed.message };
  }
  accountSession.addGames(committed.games);
  return { added: committed.added, failed, skipped: skipped + committed.skipped };
}


function invalidateSansCache(gameId) {
  if (gameId) sansCache.delete(gameId);
  else sansCache.clear();
  divergeInfoCache = new Map();
  explorerPage.invalidate();
}


/** SAN comparável: sem xeque/mate, roque unificado, peça maiúscula. */
function normalizeSan(raw) {
  let s = String(raw || "").trim().replace(/[+#]+$/g, "").replace(/[!?]+$/g, "");
  if (/^(?:0-0-0|o-o-o)$/i.test(s)) return "O-O-O";
  if (/^(?:0-0|o-o)$/i.test(s)) return "O-O";
  s = s.replace(/([a-h][1-8])([nbrq])$/i, (_, sq, p) => `${sq}=${p.toUpperCase()}`);
  let promo = "";
  const promoMatch = s.match(/^(.*)=([nbrq])$/i);
  if (promoMatch) {
    s = promoMatch[1];
    promo = `=${promoMatch[2].toUpperCase()}`;
  }
  // Peão na coluna b (b6, bxc6) começa com a mesma letra do bispo. Só vira peça se não for lance de peão.
  const pawnMove = /^[a-h](?:[1-8]|x[a-h][1-8])$/i.test(s) && /^[a-h]/.test(s);
  if (pawnMove) s = s.toLowerCase();
  else if (/^[nbrqk]/i.test(s)) s = s[0].toUpperCase() + s.slice(1).toLowerCase();
  else s = s.toLowerCase();
  return s + promo;
}

function isCompleteSan(san) {
  if (san === "O-O" || san === "O-O-O") return true;
  if (/^[a-h][1-8](=[NBRQ])?$/.test(san)) return true;
  if (/^[a-h]x[a-h][1-8](=[NBRQ])?$/.test(san)) return true;
  if (/^[NBRQK][a-h]?[1-8]?x?[a-h][1-8]$/.test(san)) return true;
  return false;
}

function isIncompleteMoveToken(raw) {
  const s = String(raw || "").replace(/[+#?!]+$/g, "");
  if (!s || isCompleteSan(normalizeSan(s))) return false;
  if (/^(?:[Oo0]|[Oo0]-)$/.test(s)) return true;
  if (/^[NBRQK]$/i.test(s)) return true;
  if (/^[a-h]$/i.test(s)) return true;
  if (/^[a-h][1-8]?x?$/i.test(s)) return true;
  if (/^[a-h][1-8]=[NBRQ]?$/i.test(s)) return true;
  if (/^[NBRQK][a-h]?[1-8]?x?$/i.test(s)) return true;
  if (/^[NBRQK][a-h][a-h]$/i.test(s)) return true;
  if (/^[NBRQK][1-8][a-h]$/i.test(s)) return true;
  return false;
}

/**
 * Linha de lances para o filtro.
 * Com número: cada lance fica preso àquele ply (1. d4 3. c4 deixa o meio livre).
 * Sem número: sequência seguida em qualquer ponto da partida. * vale um lance qualquer.
 * Aceita 1. d4 e5 2. Nc3 Nf6 e também 1 d4 - e5 2 Nc3 - Nf6.
 */
function parseMovePattern(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;

  const src = text
    .replace(/0-0-0/gi, "O-O-O")
    .replace(/o-o-o/gi, "O-O-O")
    .replace(/0-0/gi, "O-O")
    .replace(/o-o/gi, "O-O")
    .replace(/\b(?:1-0|0-1|1\/2-1\/2)\b/g, " ");

  const re = /(\d+)\.\.\.|(\d+)\.|(\d+)|(\*|\.\.\.|…)|(O-O-O|O-O)|([A-Za-z][A-Za-z0-9=+#?!-]*)/g;
  const tokens = [];
  let match;
  while ((match = re.exec(src))) {
    if (match[1]) tokens.push({ kind: "black", n: Number(match[1]) });
    else if (match[2] || match[3]) tokens.push({ kind: "white", n: Number(match[2] || match[3]) });
    else if (match[4]) tokens.push({ kind: "wild" });
    else if (match[5]) tokens.push({ kind: "san", san: match[5] });
    else if (match[6]) tokens.push({ kind: "word", raw: match[6] });
  }
  if (!tokens.length) return { error: "Não reconheci lances nesse texto." };

  const tail = tokens[tokens.length - 1];
  if (tail.kind === "word" && isIncompleteMoveToken(tail.raw)) tokens.pop();
  if (!tokens.length) return null;
  if (tokens.every((t) => t.kind === "white" || t.kind === "black")) return null;

  const steps = [];
  const pending = [];
  let cursor = null;

  function pushStep(san) {
    steps.push({ san, ply: cursor });
    if (cursor == null) pending.push(steps.length - 1);
    else cursor += 1;
  }

  for (const token of tokens) {
    if (token.kind === "white" || token.kind === "black") {
      if (token.n < 1 || token.n > 400) return { error: `Número de lance inválido: ${token.n}` };
      const ply = token.kind === "white" ? (token.n - 1) * 2 + 1 : token.n * 2;
      if (pending.length) {
        const start = ply - pending.length;
        if (start < 1) return { error: "Há lances antes do lance 1." };
        pending.forEach((idx, k) => {
          steps[idx].ply = start + k;
        });
        pending.length = 0;
      }
      cursor = ply;
      continue;
    }
    if (token.kind === "wild") {
      pushStep("*");
      continue;
    }
    const san = token.kind === "san" ? token.san : normalizeSan(token.raw);
    if (!isCompleteSan(san)) return { error: `Lance não reconhecido: ${token.raw || san}` };
    pushStep(san);
  }

  const concrete = steps.filter((step) => step.san !== "*");
  if (!concrete.length) return null;
  const pinned = concrete.filter((step) => step.ply != null).length;
  if (pinned && pinned !== concrete.length) return { error: "Numere a linha toda, ou nenhum lance." };
  return { steps, numbered: pinned === concrete.length };
}

function formatPlyPattern(steps) {
  const map = new Map();
  steps.forEach((step) => {
    if (step.ply && step.san !== "*") map.set(step.ply, step.san);
  });
  const plies = [...map.keys()].sort((a, b) => a - b);
  const parts = [];
  let expect = null;
  plies.forEach((ply) => {
    const san = map.get(ply);
    const num = Math.ceil(ply / 2);
    if (ply % 2 === 1) {
      parts.push(`${num}. ${san}`);
      expect = ply + 1;
    } else if (expect === ply) {
      parts.push(san);
      expect = null;
    } else {
      parts.push(`${num}...${san}`);
      expect = null;
    }
  });
  return parts.join(" ");
}

function describeMovePattern(pattern) {
  if (!pattern || pattern.error || !pattern.steps?.length) return "";
  if (!pattern.numbered) return `Em qualquer ponto: ${pattern.steps.map((step) => step.san).join(" ")}`;
  return formatPlyPattern(pattern.steps);
}

function gameMatchesMovePattern(game, pattern) {
  if (!pattern || pattern.error || !pattern.steps?.length) return !pattern?.error;
  const sans = getGameSans(game).map(normalizeSan);
  if (pattern.numbered) {
    return pattern.steps.every((step) => {
      if (step.san === "*") return true;
      return sans[step.ply - 1] === step.san;
    });
  }
  const width = pattern.steps.length;
  if (width > sans.length) return false;
  for (let i = 0; i <= sans.length - width; i++) {
    const fits = pattern.steps.every((step, j) => step.san === "*" || sans[i + j] === step.san);
    if (fits) return true;
  }
  return false;
}

function updateMovePatternHint(raw, pattern) {
  const el = els.filterMovesHint;
  if (!el) return;
  el.classList.remove("error");
  if (!String(raw || "").trim()) {
    el.textContent = "";
    return;
  }
  if (pattern?.error) {
    el.classList.add("error");
    el.textContent = pattern.error;
    return;
  }
  el.textContent = pattern ? describeMovePattern(pattern) : "Continue o lance…";
}

/** Dia da partida em YYYY-MM-DD (UTC), ou null se a data PGN for inválida. */
function gameDateKey(g) {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})/.exec(g.date || "");
  if (!match || match[1] === "????") return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function matchesDateFilter(g) {
  const from = filters.dateFrom || "";
  const to = filters.dateTo || "";
  if (!from && !to) return true;
  const day = gameDateKey(g);
  if (!day) return false;
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

/** Cor, resultado, data, busca e linha: o conjunto que define quais aberturas ainda existem. */
function matchesContextFilters(g) {
  if (filters.color !== "all" && myColor(g) !== filters.color) return false;
  if (filters.result !== "all") {
    const out = outcomeForMe(g);
    if (out.kind !== filters.result) return false;
  }
  if (!matchesDateFilter(g)) return false;
  const q = (filters.text || "").trim().toLowerCase();
  if (q && !gameSearchHay(g).includes(q)) return false;
  if (filters.movePattern && !gameMatchesMovePattern(g, filters.movePattern)) return false;
  return true;
}

function matchesBaseFilters(g) {
  if (!matchesContextFilters(g)) return false;
  if (filters.opening !== "all") {
    const key = `${g.eco || ""}|${g.opening || ""}`;
    if (key !== filters.opening) return false;
  }
  return true;
}

function baseFilteredGames() {
  return games.filter(matchesBaseFilters);
}

/** Linha mais comum (pluralidade) entre as partidas do grupo. */
function computeMainLine(peerGames) {
  if (peerGames.length < 2) return [];
  const histories = peerGames.map(getGameSans);
  const maxLen = Math.max(...histories.map((h) => h.length), 0);
  const main = [];
  for (let i = 0; i < maxLen && i < 60; i++) {
    const counts = new Map();
    for (const h of histories) {
      const san = h[i];
      if (!san) continue;
      counts.set(san, (counts.get(san) || 0) + 1);
    }
    if (!counts.size) break;
    let best = null;
    let bestN = -1;
    for (const [san, n] of counts) {
      if (n > bestN) {
        best = san;
        bestN = n;
      }
    }
    main.push(best);
  }
  return main;
}

function formatDivergeKey(ply, san) {
  const num = Math.ceil(ply / 2);
  const isWhite = ply % 2 === 1;
  return isWhite ? `${num}.${san}` : `${num}...${san}`;
}

function formatDivergeLabel(info) {
  if (!info) return "Linha principal";
  return `≠ ${formatDivergeKey(info.ply, info.san)}`;
}

/**
 * Onde a partida sai da linha principal do grupo.
 * key: "5.Bd3" | "main" | null (grupo insuficiente)
 */
function divergenceFromMain(game, mainLine) {
  if (!mainLine.length) return null;
  const sans = getGameSans(game);
  const len = Math.max(sans.length, mainLine.length);
  for (let i = 0; i < len; i++) {
    const san = sans[i];
    const mainSan = mainLine[i];
    if (san !== mainSan) {
      const ply = i + 1;
      const usedSan = san || "(fim)";
      return {
        ply,
        moveNumber: Math.ceil(ply / 2),
        side: ply % 2 === 1 ? "Brancas" : "Pretas",
        san: usedSan,
        mainSan: mainSan || "(—)",
        key: san ? formatDivergeKey(ply, san) : `fim@${ply}`,
        label: formatDivergeLabel({ ply, san: usedSan }),
      };
    }
  }
  return {
    ply: 0,
    moveNumber: 0,
    side: "",
    san: "",
    mainSan: "",
    key: "main",
    label: "Linha principal",
  };
}

function rebuildDivergeCache() {
  divergeInfoCache = new Map();
  const peers = baseFilteredGames();
  // Compara só dentro da mesma abertura.
  const byOpening = new Map();
  peers.forEach((g) => {
    const key = `${g.eco || "?"}|${g.opening || "?"}`;
    if (!byOpening.has(key)) byOpening.set(key, []);
    byOpening.get(key).push(g);
  });
  byOpening.forEach((group) => {
    if (group.length < 2) return;
    const mainLine = computeMainLine(group);
    group.forEach((g) => {
      divergeInfoCache.set(g.id, divergenceFromMain(g, mainLine));
    });
  });
}

function getDivergeInfo(game) {
  if (!divergeInfoCache.has(game.id) && divergeInfoCache.size === 0) {
    rebuildDivergeCache();
  }
  return divergeInfoCache.get(game.id) || null;
}

function filteredGames() {
  rebuildDivergeCache();
  return baseFilteredGames().filter((g) => {
    if (filters.diverge === "all") return true;
    const info = divergeInfoCache.get(g.id);
    if (!info) return filters.diverge === "main";
    return info.key === filters.diverge;
  });
}

function refreshOpeningFilterOptions() {
  const select = els.filterOpening;
  if (!select) return;
  const current = filters.opening;
  const map = new Map();
  games.forEach((g) => {
    if (!matchesContextFilters(g)) return;
    if (!g.eco && !g.opening) return;
    const key = `${g.eco || ""}|${g.opening || ""}`;
    const label = g.eco ? `${g.eco} · ${g.opening || "—"}` : g.opening;
    if (!map.has(key)) map.set(key, { label, n: 0 });
    map.get(key).n++;
  });
  const options = [...map.entries()].sort((a, b) =>
    a[1].label.localeCompare(b[1].label, "pt")
  );
  select.innerHTML = "";
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent = `Abertura: todas (${map.size})`;
  select.appendChild(allOpt);
  options.forEach(([k, { label, n }]) => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = `${label} (${n})`;
    select.appendChild(opt);
  });
  select.value = map.has(current) || current === "all" ? current : "all";
  filters.opening = select.value;
  refreshDivergenceFilterOptions();
}

function refreshDivergenceFilterOptions() {
  const select = els.filterDiverge;
  if (!select) return;
  const current = filters.diverge;
  rebuildDivergeCache();
  const peers = baseFilteredGames();
  const counts = new Map();
  peers.forEach((g) => {
    const info = divergeInfoCache.get(g.id);
    if (!info) return;
    const key = info.key;
    const label = info.key === "main" ? "Linha principal" : info.label;
    if (!counts.has(key)) counts.set(key, { label, n: 0 });
    counts.get(key).n++;
  });

  const entries = [...counts.entries()].sort((a, b) => {
    if (a[0] === "main") return -1;
    if (b[0] === "main") return 1;
    return a[1].label.localeCompare(b[1].label, "pt");
  });

  select.innerHTML = "";
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent =
    peers.length < 2
      ? "Divergência: (preciso de 2+ partidas)"
      : `Divergência: todas (${entries.length} linhas)`;
  select.appendChild(allOpt);

  entries.forEach(([key, { label, n }]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = `${label} (${n})`;
    select.appendChild(opt);
  });

  const valid = new Set(["all", ...counts.keys()]);
  select.value = valid.has(current) ? current : "all";
  filters.diverge = select.value;
  select.disabled = peers.length < 2;
}
function exportAnnotatedPgn() {
  const list = filteredGames();
  if (!list.length) {
    showToast("Nenhuma partida para exportar.", true);
    return;
  }
  const text = list.map(gameToAnnotatedPgn).join("\n\n");
  const blob = new Blob([text], { type: "application/x-chess-pgn" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `easy-chess-${new Date().toISOString().slice(0, 10)}.pgn`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(
    list.length === 1
      ? "PGN anotado exportado."
      : `${list.length} partidas exportadas em PGN.`
  );
}


let syncing = false;
let syncAbort = null;

function setSyncStatus(text) {
  if (!els.syncStatus) return;
  els.syncStatus.hidden = !text;
  els.syncStatus.textContent = text || "";
}

function ensureGameFingerprint(game) {
  if (typeof game.fingerprint === "string" && game.fingerprint.trim()) return game.fingerprint;
  try {
    game.fingerprint = fingerprintStoredGame(game);
  } catch (_) {
    game.fingerprint = "";
  }
  return game.fingerprint;
}

function applySessionGames() {
  games = accountSession.games();
  for (const game of games) {
    if (!game.id) game.id = uid();
    if (!game.patterns || typeof game.patterns !== "object") game.patterns = {};
    ensureGameFingerprint(game);
  }
  if (!games.some((game) => game.id === selectedId)) selectedId = games[0]?.id ?? null;
  compareIds = new Set([...compareIds].filter((id) => games.some((game) => game.id === id)));
  if (mode === "compare" && compareIds.size < 2) mode = "view";
  invalidateSansCache();
  refreshOpeningFilterOptions();
  renderAll();
}

async function finishSuccessfulChessComSync() {
  markChessComSynced();
}

function finishSyncImport() {
  invalidateSansCache();
  refreshOpeningFilterOptions();
  if (games[0]) selectedId = games[0].id;
  mode = "view";
  renderAll();
}

function syncResultText({ added, skipped, failed, variants, aborted }) {
  if (aborted && !added) return "Sincronização interrompida.";
  let head;
  if (aborted) {
    head =
      added === 1
        ? "Sincronização interrompida. 1 partida nova salva."
        : `Sincronização interrompida. ${added} partidas novas salvas.`;
  } else if (added === 1) head = "1 partida nova do Chess.com.";
  else if (added) head = `${added} partidas novas do Chess.com.`;
  else if (failed && !skipped) head = "Não foi possível ler as partidas.";
  else head = "Nenhuma partida nova.";

  const extra = [];
  if (skipped) extra.push(`${skipped} já ${skipped === 1 ? "estava" : "estavam"} na base`);
  if (variants) extra.push(`${variants} de outras variantes ficaram de fora`);
  if (failed) extra.push(`${failed} não ${failed === 1 ? "pôde ser lida" : "puderam ser lidas"}`);
  return extra.length ? `${head} ${extra.join(". ")}.` : head;
}

async function syncChessCom() {
  if (syncing) return;
  if (!auth.getSession()?.userId) {
    showToast("Entre na conta para sincronizar as partidas.", true);
    return;
  }
  const username = els.myName.value.trim();
  if (!username) {
    showToast("Informe o seu nick do Chess.com.", true);
    els.myName.focus();
    return;
  }
  myName = username;
  void persistPrefs();

  syncing = true;
  syncAbort = new AbortController();
  const signal = syncAbort.signal;
  if (els.syncBtn) els.syncBtn.textContent = "Parar";
  let added = 0;
  let skipped = 0;
  let failed = 0;
  let variants = 0;
  let aborted = false;
  let writeFailed = false;

  try {
    setSyncStatus("Buscando o histórico…");
    const archives = await listArchives(username, signal);
    if (!archives.length) {
      showToast("Esse usuário não tem partidas públicas no Chess.com.");
      await finishSuccessfulChessComSync();
      return;
    }

    for (let i = 0; i < archives.length; i++) {
      if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
      const archive = archives[i];
      setSyncStatus(`${monthLabel(archive.year, archive.month)} · ${i + 1} de ${archives.length}`);
      const monthGames = await listMonthGames(archive.url, signal);
      const batch = standardPgns(monthGames);
      variants += batch.variants;
      if (!batch.pgns.length) continue;
      const result = await importPgnText(batch.pgns.join("\n\n"), "chess.com", false);
      if (result.refused) {
        showToast("Entre na conta para sincronizar as partidas.", true);
        return;
      }
      if (result.error) {
        writeFailed = true;
        showToast(result.error, true);
        break;
      }
      added += result.added;
      skipped += result.skipped;
      failed += result.failed;
    }

    if (added) finishSyncImport();
    if (writeFailed) return;
    const nickNote = nickMismatchNote(added);
    showToast(
      syncResultText({ added, skipped, failed, variants, aborted }) +
        (nickNote ? ` ${nickNote}` : ""),
      !!nickNote
    );
    await finishSuccessfulChessComSync();
  } catch (err) {
    if (err?.name === "AbortError") {
      aborted = true;
      if (added) finishSyncImport();
      const nickNote = nickMismatchNote(added);
      showToast(
        syncResultText({ added, skipped, failed, variants, aborted }) +
          (nickNote ? ` ${nickNote}` : ""),
        !!nickNote
      );
      return;
    }
    if (added) finishSyncImport();
    showToast(err.message || "Não foi possível sincronizar.", true);
  } finally {
    syncing = false;
    syncAbort = null;
    if (els.syncBtn) els.syncBtn.textContent = "Sincronizar";
    setSyncStatus("");
  }
}

async function importFiles(fileList) {
  if (syncing) {
    showToast("Espere a sincronização terminar.", true);
    return;
  }
  if (!auth.getSession()?.userId) {
    showToast("Entre na conta para importar partidas.", true);
    return;
  }
  const files = Array.from(fileList || []);
  if (!files.length) {
    showToast("Nenhum arquivo selecionado.", true);
    return;
  }
  let total = 0;
  let failures = 0;
  let skipped = 0;
  try {
    for (const file of files) {
      const text = await readFileAsText(file);
      if (!String(text).trim()) {
        failures++;
        continue;
      }
      const result = await importPgnText(text, file.name);
      if (result.refused) {
        showToast("Entre na conta para importar partidas.", true);
        return;
      }
      if (result.error) {
        showToast(result.error, true);
        return;
      }
      total += result.added;
      failures += result.failed;
      skipped += result.skipped;
    }
  } catch (err) {
    showToast(err.message || "Erro ao importar.", true);
    showBanner(err.message || "Erro ao importar.");
    return;
  }

  els.fileInput.value = "";
  if (!total) {
    if (skipped) {
      showToast(
        skipped === 1
          ? "Essa partida já está na base."
          : `Nenhuma partida nova. ${skipped} já estavam na base.`
      );
    } else {
      showToast(failures ? "Não foi possível ler o PGN." : "Nenhuma partida válida.", true);
    }
    return;
  }
  invalidateSansCache();
  refreshOpeningFilterOptions();
  selectedId = games[0].id;
  mode = "view";
  renderAll();
  const skippedNote = skipped
    ? ` ${skipped} já ${skipped === 1 ? "estava" : "estavam"} na base.`
    : "";
  const nickNote = nickMismatchNote(total);
  showToast(
    (total === 1 ? "1 partida nova salva." : `${total} partidas novas salvas.`) +
      skippedNote +
      (nickNote ? ` ${nickNote}` : ""),
    !!nickNote
  );
}


function findGame(id) {
  return games.find((g) => g.id === id);
}

function paintFiltersBadge() {
  const extra = [
    filters.color !== "all",
    filters.result !== "all",
    !!filters.dateFrom,
    !!filters.dateTo,
    filters.opening !== "all",
    filters.diverge !== "all",
  ].filter(Boolean).length;
  const text = extra ? String(extra) : "";
  els.filtersBadge.textContent = text;
  if (els.filtersRevealBadge) els.filtersRevealBadge.textContent = text;
}

/** Na comparação a coluna de filtros some. A lista volta sob demanda, sem o formulário. */
function syncGamesLayout() {
  if (mode !== "compare") {
    compareFiltersOpen = false;
    compareListOpen = false;
  }
  const comparing = mode === "compare";
  els.gamesLayout.classList.toggle("comparing", comparing);
  els.gamesLayout.classList.toggle("compare-list-open", comparing && compareListOpen);
  els.gamesLayout.classList.toggle("compare-filters-open", comparing && compareFiltersOpen);
  if (!els.filtersReveal) return;
  const open = comparing && compareFiltersOpen;
  els.filtersRevealLabel.textContent = open ? "Ocultar filtros" : "Filtros";
  els.filtersReveal.classList.toggle("active-mode", open);
  els.filtersReveal.title = open ? "Esconder os filtros" : "Mostrar os filtros";
  els.filtersReveal.setAttribute("aria-expanded", open ? "true" : "false");
}

function renderList() {
  paintFiltersBadge();
  const status = accountSession.status();
  if (status !== "ready") {
    els.count.textContent = "0 partidas";
    els.compareBtn.disabled = true;
    els.compareBtn.classList.remove("active-mode");
    els.compareBtn.textContent = "Comparar (0)";
    els.list.innerHTML = `<li class="empty">${gamesGateHtml(status, escapeHtml)}</li>`;
    return;
  }
  const visible = filteredGames();
  const n = games.length;
  const v = visible.length;
  els.count.textContent =
    v === n
      ? n === 1
        ? "1 partida"
        : `${n} partidas`
      : `${v} de ${n} partidas`;
  els.compareBtn.disabled = compareIds.size < 2;
  els.compareBtn.classList.toggle("active-mode", mode === "compare");
  els.compareBtn.textContent =
    mode === "compare" ? "Sair da comparação" : `Comparar (${compareIds.size})`;

  if (!n) {
    els.list.innerHTML = `<li class="empty">Nenhuma partida nesta conta.</li>`;
    return;
  }
  if (!v) {
    els.list.innerHTML = `<li class="empty">Nenhuma partida com esses filtros.</li>`;
    return;
  }

  els.list.innerHTML = visible
    .map((g) => {
      const out = outcomeForMe(g);
      const checked = compareIds.has(g.id) ? "checked" : "";
      const active = g.id === selectedId && mode === "view" ? "active" : "";
      const compareOn = compareIds.has(g.id) ? "compare-on" : "";
      const opening =
        g.eco || g.opening
          ? `<div class="opening-tag">${escapeHtml(g.eco ? g.eco + " · " : "")}${escapeHtml(g.opening || "")}</div>`
          : "";
      const divInfo = getDivergeInfo(g);
      const diverge =
        divInfo && divInfo.key === "main"
          ? `<div class="diverge-tag mainline">Linha principal</div>`
          : divInfo
            ? `<div class="diverge-tag" title="Sai da linha mais comum do grupo filtrado">${escapeHtml(divInfo.label)} (vs ${escapeHtml(formatDivergeKey(divInfo.ply, divInfo.mainSan))})</div>`
            : "";
      return `
        <li data-id="${g.id}" class="${active} ${compareOn}">
          <input type="checkbox" data-compare="${g.id}" ${checked} title="Selecionar para comparar" />
          <div>
            <div class="players">#${g.number || "—"} · ${escapeHtml(g.white)} vs ${escapeHtml(g.black)}</div>
            <div class="meta">
              <span class="badge ${out.kind}">${escapeHtml(out.label)}</span>
              <span>${escapeHtml(formatDate(g.date))}</span>
              ${g.event ? `<span>${escapeHtml(g.event)}</span>` : ""}
            </div>
            ${opening}
            ${diverge}
          </div>
        </li>`;
    })
    .join("");
}

function selectGame(id) {
  selectedId = id;
  mode = "view";
  const game = findGame(id);
  if (!game) {
    positions = [];
    renderAll();
    return;
  }
  positions = buildPositions(game.pgn);
  plyIndex = 0;
  lastMove = null;
  renderAll();
}

function goToPly(index) {
  plyIndex = Math.max(0, Math.min(index, positions.length - 1));
  const pos = positions[plyIndex];
  lastMove = pos.from ? { from: pos.from, to: pos.to } : null;
  updateViewerBoard();
  updateMovesActive();
  previewEngine();
  paintReport();
}

function updateViewerBoard() {
  const boardEl = document.getElementById("board");
  const game = findGame(selectedId);
  if (!boardEl || !positions.length || !game) return;
  renderBoard(boardEl, positions[plyIndex].fen, lastMove, myOrientation(game));
  const label = document.getElementById("ply-label");
  if (label) {
    label.textContent =
      plyIndex === 0 ? "Posição inicial" : `Lance ${plyIndex} de ${positions.length - 1}`;
  }
  ["btn-start", "btn-prev", "btn-next", "btn-end"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === "btn-start" || id === "btn-prev") el.disabled = plyIndex === 0;
    else el.disabled = plyIndex >= positions.length - 1;
  });
}

function scrollMoveInList(el) {
  const scroller = el.closest(".moves-scroll");
  if (!scroller) return;
  const elRect = el.getBoundingClientRect();
  const box = scroller.getBoundingClientRect();
  const header = scroller.querySelector("thead");
  const headerH = header ? header.getBoundingClientRect().height : 0;
  if (elRect.top < box.top + headerH) {
    scroller.scrollTop -= box.top + headerH - elRect.top;
  } else if (elRect.bottom > box.bottom) {
    scroller.scrollTop += elRect.bottom - box.bottom;
  }
}

function updateMovesActive() {
  document.querySelectorAll("#viewer-moves .ply").forEach((el) => {
    const on = Number(el.dataset.ply) === plyIndex;
    el.classList.toggle("active", on);
    if (on) scrollMoveInList(el);
  });
}

const ENGINE_DEPTH = 14;
const ENGINE_OK = 100;
const ENGINE_ERRO = 300;
let studyGen = 0;
let analyzingId = null;
let engineClient = null;
let engineBoot = null;
let engineFailed = false;
const fenCache = new Map();

function cancelStudy() {
  studyGen++;
  analyzingId = null;
}

function bootEngine() {
  if (engineFailed) return Promise.reject(new Error("Motor indisponível"));
  if (engineBoot) return engineBoot;
  if (typeof StockfishClient === "undefined") {
    engineFailed = true;
    return Promise.reject(new Error("js/engine.js não carregou"));
  }
  engineClient = StockfishClient.create();
  engineBoot = engineClient.ensure().catch((err) => {
    engineFailed = true;
    engineBoot = null;
    throw err;
  });
  return engineBoot;
}

function classFromLoss(loss) {
  if (loss >= ENGINE_ERRO) return "critico";
  if (loss >= ENGINE_OK) return "erro";
  return "ok";
}

function paintEval(row, orientation) {
  const bar = document.getElementById("eval-bar");
  const fill = document.getElementById("eval-fill");
  if (!bar || !fill) return;
  if (!row) {
    fill.style.height = "50%";
    fill.style.background = "";
    bar.style.background = "";
    bar.title = "Sem análise";
    return;
  }
  const whiteBottom = orientation !== "black";
  const share = whiteShare(row.wcp || 0);
  const bottomPct = whiteBottom ? share : 100 - share;
  const styles = getComputedStyle(document.documentElement);
  const light = styles.getPropertyValue("--eval-light").trim() || "#f3f0e6";
  const dark = styles.getPropertyValue("--eval-dark").trim() || "#121212";
  fill.style.height = bottomPct.toFixed(1) + "%";
  fill.style.background = whiteBottom ? light : dark;
  bar.style.background = whiteBottom ? dark : light;
  const label =
    row.terminal === "mate"
      ? "Xeque-mate"
      : row.terminal === "draw"
        ? "Empate"
        : "Avaliação " + formatEval(row.wcp || 0, row.wmate);
  bar.title = label;
}

function analysisProgress(game) {
  let done = 0;
  for (let i = 0; i < positions.length; i++) {
    if (rowReady(game.engine && game.engine[i], i)) done++;
  }
  return { done, total: positions.length };
}

function engineActionHtml(game) {
  if (engineFailed) return "";
  if (analyzingId === game.id) {
    const { done, total } = analysisProgress(game);
    return `<span class="engine-muted">Analisando… ${done} de ${total}</span><button type="button" data-engine="stop">Parar</button>`;
  }
  const { done, total } = analysisProgress(game);
  if (done >= total) return "";
  const label = done ? "Continuar análise" : "Analisar partida";
  return `<button type="button" class="primary" data-engine="start">${label}</button>`;
}

function paintEnginePanel(game, ply) {
  const el = document.getElementById("engine-panel");
  if (!el) return;
  const row = game.engine && game.engine[ply];
  const lines = [];
  if (engineFailed) {
    lines.push(`<span class="loss-erro">Motor indisponível nesta sessão.</span>`);
  } else if (!row) {
    const msg = analyzingId === game.id ? "Esta posição ainda não foi analisada." : "Partida sem análise do motor.";
    lines.push(`<span class="engine-muted">${msg}</span>`);
  } else {
    const evalText =
      row.terminal === "mate" ? "Xeque-mate" : row.terminal === "draw" ? "Empate" : formatEval(row.wcp || 0, row.wmate);
    lines.push(`<div>Avaliação <strong>${escapeHtml(evalText)}</strong></div>`);
    if (ply > 0 && row.klass) {
      const grade = positions[ply] ? gradeAt(game, positions, ply) : null;
      const label = grade ? gradeLabel(grade).toLowerCase() : "";
      const loss = (Math.max(0, row.loss || 0) / 100).toFixed(1);
      lines.push(
        `<div>Melhor lance <strong>${escapeHtml(row.best || "—")}</strong> · jogado <strong>${escapeHtml(row.played || "—")}</strong></div>`
      );
      lines.push(`<div class="engine-grade ${grade || ""}">${loss} peões${label ? ` · ${label}` : ""}</div>`);
    } else if (ply === 0 && row.best) {
      lines.push(`<div>Melhor lance <strong>${escapeHtml(row.best)}</strong></div>`);
    }
  }
  el.innerHTML = `<div class="engine-info">${lines.join("")}</div><div class="engine-action">${engineActionHtml(game)}</div>`;
}

function previewEngine() {
  const game = findGame(selectedId);
  if (!game || mode !== "view") return;
  const row = game.engine && game.engine[plyIndex];
  paintEval(row || null, myOrientation(game));
  paintEnginePanel(game, plyIndex);
  coachPanel.sync(game, positions.length, positions);
}

function summarizeMove(ply, cur, prev) {
  const fen = positions[ply].fen;
  const white = toWhite(cur, fen);
  const row = {
    wcp: Math.round(white.wcp),
    wmate: white.wmate,
    loss: null,
    best: null,
    played: positions[ply].san || null,
    klass: null,
    depth: cur.depth || 0,
    terminal: cur.terminal || null,
  };
  if (ply === 0) {
    row.best = cur.bestUci ? uciToSan(fen, cur.bestUci) : null;
    row.played = null;
    return row;
  }
  if (!prev) return row;
  const prevFen = positions[ply - 1].fen;
  const before = toWhite(prev, prevFen);
  const moverWhite = prevFen.split(" ")[1] !== "b";
  const moverBefore = moverWhite ? before.wcp : -before.wcp;
  const moverAfter = moverWhite ? white.wcp : -white.wcp;
  let loss = Math.max(0, Math.round(moverBefore - moverAfter));
  const playedUci = positions[ply].uci;
  if (playedUci && prev.bestUci && normUci(playedUci) === normUci(prev.bestUci)) loss = 0;
  row.loss = loss;
  row.best = prev.bestUci ? uciToSan(prevFen, prev.bestUci) : null;
  row.klass = classFromLoss(loss);
  row.depth = Math.min(cur.depth || 0, prev.depth || 0);
  return row;
}

function bestMoveHint(game, ply) {
  const row = game && game.engine && game.engine[ply];
  if (!row || !row.best) return "";
  if (row.klass !== "erro" && row.klass !== "critico") return "";
  if (row.played && row.best === row.played) return "";
  return "Melhor lance: " + row.best;
}

function hintAttr(game, ply) {
  const text = bestMoveHint(game, ply);
  return text ? ` data-hint="${escapeHtml(text)}"` : "";
}

function paintMoveHint(game, ply) {
  const el = document.querySelector(`#viewer-moves td.ply[data-ply="${ply}"]`);
  if (!el) return;
  const text = bestMoveHint(game, ply);
  if (text) el.dataset.hint = text;
  else delete el.dataset.hint;
}

function storeEngineRow(game, ply, row) {
  if (!game.engine) game.engine = {};
  game.engine[ply] = row;
  paintMoveHint(game, ply);
  if (mode === "view" && selectedId === game.id) {
    paintMoveGrade(game, ply);
    paintMoveGrade(game, ply + 1);
    paintReport();
  }
}

function gradeSpan(game, ply) {
  const grade = gradeAt(game, positions, ply);
  const mark = grade ? gradeMark(grade) : "";
  return mark ? `<span class="mv-grade ${grade}" title="${escapeHtml(gradeLabel(grade))}">${mark}</span>` : "";
}

function paintMoveGrade(game, ply) {
  const el = document.querySelector(`#viewer-moves td.ply[data-ply="${ply}"]`);
  if (!el || !positions[ply]) return;
  el.innerHTML = escapeHtml(positions[ply].san) + gradeSpan(game, ply);
}

function paintReport() {
  const el = document.getElementById("game-report");
  const game = findGame(selectedId);
  if (!el || !game || mode !== "view" || !positions.length) return;
  el.innerHTML = reportHtml(game, positions, plyIndex, myColor(game));
}

function rowReady(row, ply) {
  if (!row || (row.depth || 0) < ENGINE_DEPTH - 1) return false;
  if (row.terminal === "mate" && positions[ply]) {
    const whiteMated = String(positions[ply].fen).split(" ")[1] === "w";
    if ((row.wcp < 0) !== whiteMated) return false;
  }
  if (ply === 0) return true;
  return !!row.klass;
}

async function analyzeFen(fen, onInfo) {
  const hit = fenCache.get(fen);
  if (hit) {
    if (onInfo) onInfo(hit);
    return hit;
  }
  const terminal = terminalResult(fen, ENGINE_DEPTH);
  if (terminal) {
    fenCache.set(fen, terminal);
    if (onInfo) onInfo(terminal);
    return terminal;
  }
  const result = await engineClient.analyze(fen, { depth: ENGINE_DEPTH, onInfo });
  if (!result.discarded && (result.depth || 0) >= ENGINE_DEPTH - 1) fenCache.set(fen, result);
  return result;
}

function startAnalysis() {
  const game = findGame(selectedId);
  if (mode !== "view" || !game || !positions.length || analyzingId === game.id) return;
  cancelStudy();
  analyzingId = game.id;
  previewEngine();
  runAnalysis(game, studyGen);
}

function stopAnalysis() {
  cancelStudy();
  void persistAnalysis(findGame(selectedId));
  previewEngine();
}

async function runAnalysis(game, my) {
  try {
    await bootEngine();
  } catch (err) {
    console.error(err);
    engineFailed = true;
    analyzingId = null;
    previewEngine();
    showBanner("Motor indisponível. A análise não vai funcionar nesta sessão.");
    return;
  }
  const live = () => my === studyGen && mode === "view" && selectedId === game.id;
  for (let i = 0; i < positions.length; i++) {
    if (!live()) break;
    if (rowReady(game.engine && game.engine[i], i)) continue;
    const step = await analyzeFen(positions[i].fen);
    if (!live() || step.discarded) break;
    const prevStep = i > 0 ? fenCache.get(positions[i - 1].fen) || (await analyzeFen(positions[i - 1].fen)) : null;
    if (!live() || (prevStep && prevStep.discarded)) break;
    const done = summarizeMove(i, step, prevStep);
    storeEngineRow(game, i, done);
    if (i % 10 === 0) void persistAnalysis(game);
    if (i === plyIndex) paintEval(done, myOrientation(game));
    paintEnginePanel(game, plyIndex);
  }
  void persistAnalysis(game);
  if (my !== studyGen) return;
  analyzingId = null;
  if (mode === "view" && selectedId === game.id) previewEngine();
}

function renderViewer() {
  const game = findGame(selectedId);
  if (!game) {
    const status = accountSession.status();
    if (status !== "ready") {
      els.workspace.innerHTML = `
        <div class="viewer empty-state" id="viewer">
          ${gamesGateHtml(status, escapeHtml)}
        </div>`;
      return;
    }
    els.workspace.innerHTML = `
      <div class="viewer empty-state" id="viewer">
        <div class="drop-zone" id="drop-zone">
          <p>Arraste um arquivo <strong>.pgn</strong> aqui</p>
          <p style="margin-top:0.5rem;font-size:0.85rem">ou use <strong>Importar PGN</strong> em Dados</p>
        </div>
      </div>`;
    bindDropZone(document.getElementById("drop-zone"));
    return;
  }

  if (!positions.length || positions._gameId !== game.id) {
    positions = buildPositions(game.pgn);
    positions._gameId = game.id;
    plyIndex = 0;
    lastMove = null;
  }

  const out = outcomeForMe(game);
  const elo =
    game.whiteElo || game.blackElo
      ? `Elo ${game.whiteElo || "?"} / ${game.blackElo || "?"}`
      : "";

  const moveRows = [];
  for (let i = 1; i < positions.length; i += 2) {
    const moveNum = Math.ceil(i / 2);
    const whitePos = positions[i];
    const blackPos = positions[i + 1];
    const whiteCell = `<td class="ply" data-ply="${i}"${hintAttr(game, i)}>${escapeHtml(whitePos.san)}${gradeSpan(game, i)}</td>`;
    const blackCell = blackPos
      ? `<td class="ply" data-ply="${i + 1}"${hintAttr(game, i + 1)}>${escapeHtml(blackPos.san)}${gradeSpan(game, i + 1)}</td>`
      : `<td class="empty-cell">—</td>`;
    moveRows.push(`<tr><td class="num">${moveNum}</td>${whiteCell}${blackCell}</tr>`);
  }
  const movesHtml = moveRows.length
    ? `<table class="viewer-moves" id="viewer-moves">
        <thead><tr><th class="num-col">#</th><th>Brancas</th><th>Pretas</th></tr></thead>
        <tbody>${moveRows.join("")}</tbody>
      </table>`
    : `<p style="color:var(--muted);font-size:0.84rem;margin:0.4rem 0">Sem lances</p>`;

  const openingLine =
    game.eco || game.opening
      ? `<span>${escapeHtml(game.eco ? game.eco + " · " : "")}${escapeHtml(game.opening || "")}</span>`
      : "";

  els.workspace.innerHTML = `
    <div class="viewer" id="viewer">
      <div class="game-info">
        <h2>#${game.number || "—"} · ${escapeHtml(game.white)} vs ${escapeHtml(game.black)}</h2>
        <div class="details">
          <span class="badge ${out.kind}">${escapeHtml(out.label)}</span>
          <span>${escapeHtml(formatDate(game.date))}</span>
          ${openingLine}
          ${game.event ? `<span>${escapeHtml(game.event)}</span>` : ""}
          ${elo ? `<span>${escapeHtml(elo)}</span>` : ""}
          ${game.termination ? `<span>${escapeHtml(game.termination)}</span>` : ""}
        </div>
      </div>
      <div class="viewer-play">
        <div class="viewer-board-col">
          <div class="engine-panel" id="engine-panel"></div>
          <div class="board-row">
            <div class="eval-col" title="Avaliação do motor">
              <div class="eval-bar" id="eval-bar"><div class="eval-fill" id="eval-fill"></div></div>
            </div>
            <div class="board-wrap" id="board"></div>
          </div>
          <div class="controls">
            <button type="button" id="btn-start" title="Início">⏮</button>
            <button type="button" id="btn-prev" title="Anterior">◀</button>
            <button type="button" id="btn-next" title="Próximo">▶</button>
            <button type="button" id="btn-end" title="Final">⏭</button>
            <button type="button" id="btn-flip" title="Girar tabuleiro">↻</button>
            <span id="ply-label" style="color:var(--muted);font-size:0.82rem;margin-left:0.25rem"></span>
          </div>
        </div>
        <div class="moves-panel">
          <h3>Lances</h3>
          <div class="moves-scroll">${movesHtml}</div>
        </div>
      </div>
      <div class="game-report" id="game-report"></div>
      <div class="coach-panel" id="coach-panel"></div>
    </div>`;

  document.getElementById("engine-panel").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-engine]");
    if (!btn) return;
    if (btn.dataset.engine === "start") startAnalysis();
    else stopAnalysis();
  });

  document.getElementById("game-report").addEventListener("click", (e) => {
    const svg = e.target.closest("#rep-chart");
    if (svg) goToPly(plyFromChartClick(svg, e, positions));
  });

  document.getElementById("btn-start").onclick = () => goToPly(0);
  document.getElementById("btn-prev").onclick = () => goToPly(plyIndex - 1);
  document.getElementById("btn-next").onclick = () => goToPly(plyIndex + 1);
  document.getElementById("btn-end").onclick = () => goToPly(positions.length - 1);
  document.getElementById("btn-flip").onclick = () => {
    game.orientation = myOrientation(game) === "white" ? "black" : "white";
    void persistAnalysis(game);
    updateViewerBoard();
    previewEngine();
  };

  const movesEl = document.getElementById("viewer-moves");
  if (movesEl) {
    movesEl.querySelectorAll(".ply").forEach((el) => {
      el.onclick = () => goToPly(Number(el.dataset.ply));
    });
  }

  goToPly(Math.min(plyIndex, positions.length - 1));
  void coachPanel.mount(document.getElementById("coach-panel"), game, positions.length, positions);
}


const nav = createNav();

const accountPage = createAccountPage({
  auth,
  escapeHtml,
  showToast,
});

function retryAccountGames() {
  void accountSession.retry();
}

const homePage = createHomePage({
  getGames: () => games,
  getGamesViewState: () => accountSession.status(),
  getMyName: () => myName,
  getLastChessComSyncAt: () => lastChessComSyncAt,
  myColor,
  outcomeForMe,
  navigate,
  onOpenGame(id) {
    navigate("games");
    selectGame(id);
  },
  onSync() {
    navigate("data");
    syncChessCom();
  },
  onRetryGames: retryAccountGames,
});

const statsPage = createStatsPage({
  getGames: () => games,
  getGamesViewState: () => accountSession.status(),
  getMyName: () => myName,
  myColor,
  outcomeForMe,
  onRetryGames: retryAccountGames,
});

const explorerPage = createExplorerPage({
  getGames: () => games,
  getGamesViewState: () => accountSession.status(),
  getMyName: () => myName,
  myColor,
  getGameSans,
  onOpenGame(id, ply) {
    navigate("games");
    selectGame(id);
    goToPly(ply);
  },
  onOpenStudy(id, path) {
    navigate("study");
    studyPage.openAt(id, path);
  },
  showToast,
  onRetryGames: retryAccountGames,
  getStudiesStatus: () => accountStudies.status(),
  persistStudy: (study) => accountStudies.persistStudy(study),
});

const studyPage = createStudyPage({
  onOpenExplorer(spec) {
    explorerPage.openAt(spec);
    navigate("explorer");
  },
  showToast,
  getStudiesStatus: () => accountStudies.status(),
  onRetryStudies() {
    void accountStudies.retry();
  },
  persistStudy: (study) => accountStudies.persistStudy(study),
  persistDelete: (id) => accountStudies.persistDelete(id),
});

const comparePage = createCompare({
  selectedGames: () => games.filter((g) => compareIds.has(g.id)),
  getMoveCount: () => compareMoveCount,
  setMoveCount: (n) => {
    compareMoveCount = n;
  },
  getLockstep: () => compareLockstep,
  setLockstep: (v) => {
    compareLockstep = v;
  },
  outcomeForMe,
  myOrientation,
  hintAttr,
  persist,
  cancelStudy,
  findGame,
  workspace: els.workspace,
  getListOpen: () => compareListOpen,
  toggleList() {
    compareListOpen = !compareListOpen;
    syncGamesLayout();
  },
  leaveCompare() {
    mode = "view";
    renderAll();
  },
  exitCompare() {
    mode = "view";
    renderAll();
    showToast("Selecione pelo menos 2 partidas para comparar.", true);
  },
});

const PAGES = {
  home: { path: "inicio", title: "Início" },
  about: { path: "como-funciona", title: "Como funciona" },
  games: { path: "partidas", title: "Partidas" },
  stats: { path: "estatisticas", title: "Estatísticas" },
  explorer: { path: "explorador", title: "Explorador" },
  study: { path: "estudos", title: "Estudos" },
  account: { path: "conta", title: "Conta" },
  data: { path: "dados", title: "Dados" },
};
const screens = { stats: statsPage, explorer: explorerPage, study: studyPage };
let page = null;

function pageFromHash() {
  const path = location.hash.replace(/^#\/?/, "");
  return Object.keys(PAGES).find((key) => PAGES[key].path === path) || "home";
}

function showPage(next) {
  if (next === page) return;
  page = next;
  document.body.dataset.page = next;
  for (const [key, screen] of Object.entries(screens)) {
    const open = key === next;
    if (screen.isOpen() !== open) screen.setOpen(open);
  }
  if (next === "home") homePage.render();
  if (next === "account") accountPage.render();
  if (next === "data") paintDataGamesGate();
  nav.setActive(next, PAGES[next].title);
  document.title = `${PAGES[next].title} · Easy Chess`;
  window.scrollTo(0, 0);
}

function navigate(next) {
  showPage(next);
  const hash = `#/${PAGES[next].path}`;
  if (location.hash !== hash) location.hash = hash;
}

window.addEventListener("hashchange", () => showPage(pageFromHash()));

function paintDataGamesGate() {
  const gate = document.getElementById("data-games-gate");
  const actions = document.getElementById("data-games-actions");
  if (!gate || !actions) return;
  if (auth.getSession()?.userId) {
    gate.hidden = true;
    gate.innerHTML = "";
    actions.hidden = false;
    return;
  }
  gate.hidden = false;
  gate.innerHTML = gamesGateHtml("signed-out", escapeHtml);
  actions.hidden = true;
}

function renderAll() {
  syncGamesLayout();
  renderList();
  if (mode === "compare") comparePage.render();
  else renderViewer();
  if (page === "home") homePage.render();
  if (page === "account") accountPage.render();
  if (page === "data") paintDataGamesGate();
  if (statsPage.isOpen()) statsPage.render();
  if (explorerPage.isOpen()) explorerPage.render();
  nav.setCount(accountSession.status() === "ready" ? games.length : 0);
  nav.setUser(myName);
  paintNickBanner();
}

function bindDropZone(zone) {
  if (!zone) return;
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    importFiles(e.dataTransfer?.files);
  });
}

// events
els.fileInput.addEventListener("change", (e) => importFiles(e.target.files));

if (els.syncBtn) {
  els.syncBtn.addEventListener("click", () => {
    if (syncing) {
      syncAbort?.abort();
      return;
    }
    syncChessCom();
  });
}

els.exportPgnBtn.addEventListener("click", exportAnnotatedPgn);

function readFiltersFromUi() {
  const moves = els.filterMoves.value || "";
  filters = {
    text: els.filterText.value || "",
    moves,
    movePattern: parseMovePattern(moves),
    color: els.filterColor.value || "all",
    result: els.filterResult.value || "all",
    dateFrom: (els.filterDateFrom && els.filterDateFrom.value) || "",
    dateTo: (els.filterDateTo && els.filterDateTo.value) || "",
    opening: els.filterOpening.value || "all",
    diverge: els.filterDiverge.value || "all",
  };
  updateMovePatternHint(moves, filters.movePattern);
  // Abertura e divergência acompanham as partidas que sobraram.
  // Trocar a abertura não remonta a própria lista (senão ela colapsa na opção escolhida).
  if (document.activeElement === els.filterDiverge) {
    renderList();
  } else if (document.activeElement === els.filterOpening) {
    refreshDivergenceFilterOptions();
    renderList();
  } else {
    refreshOpeningFilterOptions();
    renderList();
  }
}

els.filterText.addEventListener("input", readFiltersFromUi);
els.filterMoves.addEventListener("input", readFiltersFromUi);
els.filterColor.addEventListener("change", readFiltersFromUi);
els.filterResult.addEventListener("change", readFiltersFromUi);
if (els.filterDateFrom) els.filterDateFrom.addEventListener("change", readFiltersFromUi);
if (els.filterDateTo) els.filterDateTo.addEventListener("change", readFiltersFromUi);
els.filterOpening.addEventListener("change", readFiltersFromUi);
els.filterDiverge.addEventListener("change", readFiltersFromUi);

els.filtersReveal.addEventListener("click", () => {
  if (mode !== "compare") return;
  compareFiltersOpen = !compareFiltersOpen;
  syncGamesLayout();
});

els.compareBtn.addEventListener("click", () => {
  if (mode === "compare") {
    mode = "view";
    renderAll();
    return;
  }
  if (compareIds.size < 2) {
    showToast("Marque 2 ou mais partidas na lista.", true);
    return;
  }
  comparePage.resetPly(); // reposiciona na divergência / padrão
  mode = "compare";
  renderAll();
});

els.selectAllBtn.addEventListener("click", () => {
  filteredGames().forEach((g) => compareIds.add(g.id));
  renderList();
});

els.selectNoneBtn.addEventListener("click", () => {
  compareIds.clear();
  if (mode === "compare") mode = "view";
  renderAll();
});

els.myName.addEventListener("change", () => {
  myName = els.myName.value.trim();
  void persistPrefs();
  refreshOpeningFilterOptions();
  explorerPage.invalidate();
  renderAll();
});

els.workspace.addEventListener("click", (e) => {
  const retry = e.target.closest("[data-retry-games]");
  if (!retry) return;
  e.preventDefault();
  retryAccountGames();
});

els.list.addEventListener("click", (e) => {
  const retry = e.target.closest("[data-retry-games]");
  if (retry) {
    e.preventDefault();
    retryAccountGames();
    return;
  }
  const check = e.target.closest("input[data-compare]");
  if (check) {
    e.stopPropagation();
    const id = check.dataset.compare;
    if (check.checked) compareIds.add(id);
    else compareIds.delete(id);
    renderList();
    if (mode === "compare") {
      if (compareIds.size < 2) {
        mode = "view";
        syncGamesLayout();
        renderViewer();
      } else comparePage.render();
    }
    return;
  }
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  selectGame(li.dataset.id);
});

["dragover", "drop"].forEach((evt) => {
  document.addEventListener(evt, (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
});
document.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files);
});

let moveHintEl = null;

function hideMoveHint() {
  if (moveHintEl) moveHintEl.hidden = true;
}

function showMoveHint(anchor, text) {
  if (!moveHintEl) {
    moveHintEl = document.createElement("div");
    moveHintEl.className = "move-hint";
    moveHintEl.hidden = true;
    document.body.appendChild(moveHintEl);
  }
  moveHintEl.textContent = text;
  moveHintEl.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = moveHintEl.offsetWidth;
  const height = moveHintEl.offsetHeight;
  let left = rect.left + rect.width / 2 - width / 2;
  let top = rect.top - height - 6;
  if (top < 8) top = rect.bottom + 6;
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
  moveHintEl.style.left = left + "px";
  moveHintEl.style.top = top + "px";
}

document.addEventListener("mouseover", (e) => {
  const el = e.target.closest && e.target.closest("[data-hint]");
  if (!el || !el.dataset.hint) {
    hideMoveHint();
    return;
  }
  showMoveHint(el, el.dataset.hint);
});
document.addEventListener("mouseout", (e) => {
  const el = e.target.closest && e.target.closest("[data-hint]");
  if (!el) return;
  const next = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-hint]");
  if (next === el) return;
  hideMoveHint();
});
document.addEventListener("scroll", hideMoveHint, true);

document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if ((tag === "INPUT" && document.activeElement.type !== "checkbox") || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (page === "explorer") {
    explorerPage.handleKey(e);
    return;
  }
  if (page === "study") {
    studyPage.handleKey(e);
    return;
  }
  if (page !== "games") return;

  if (mode === "compare" && compareIds.size >= 2) {
    comparePage.handleKey(e);
    return;
  }

  if (mode !== "view" || !selectedId || !positions.length) return;
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    goToPly(plyIndex - 1);
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    goToPly(plyIndex + 1);
  } else if (e.key === "Home") {
    e.preventDefault();
    goToPly(0);
  } else if (e.key === "End") {
    e.preventDefault();
    goToPly(positions.length - 1);
  }
});

if (typeof Chess === "undefined") {
  showBanner("Erro: vendor/chess.min.js não carregou. Use: python3 -m http.server 8765", true);
  showToast("vendor/chess.min.js não carregou.", true);
}

function applyOpeningsToGames() {
  let tagged = 0;
  games.forEach((g) => {
    try {
      enrichGameOpening(g);
      if (g.eco) tagged++;
    } catch (err) {
      console.error("ECO", err);
    }
  });
  refreshOpeningFilterOptions();
  return tagged;
}

// Aberturas: aplica de forma síncrona se a base já estiver em memória
let openingsTagged = 0;
try {
  if (typeof OpeningBook !== "undefined" && OpeningBook.isReady()) {
    openingsTagged = applyOpeningsToGames();
  }
} catch (err) {
  console.error(err);
}

showPage(pageFromHash());
paintLastChessComSync();
renderAll();

auth.subscribe((session) => {
  if (session?.userId) {
    void accountSession.load(session);
    void accountStudies.load(session);
  } else {
    accountSession.clear();
    accountStudies.clear();
  }
});
accountStudies.subscribe(() => {
  if (page === "study") studyPage.render();
  if (explorerPage.isOpen()) explorerPage.render();
});
accountSession.subscribe((snap) => {
  applySessionPrefs(snap.prefs);
  applySessionGames();
  if (snap.status === "error" && snap.error) showToast(snap.error, true);
  else if (snap.prefsError) showToast(snap.prefsError, true);
});
void auth.start();

if (typeof OpeningBook !== "undefined" && OpeningBook.isReady() && games.length) {
  showToast(`Aberturas: ${openingsTagged}/${games.length} com ECO.`);
} else if (typeof OpeningBook !== "undefined") {
  OpeningBook.load("./data/openings.json")
    .then(() => {
      openingsTagged = applyOpeningsToGames();
      renderAll();
      if (games.length) showToast(`Aberturas: ${openingsTagged}/${games.length} com ECO.`);
    })
    .catch((err) => {
      console.error(err);
      showToast("Falha ao carregar base de aberturas.", true);
    });
} else {
  showToast("openings.js não carregou — ECO indisponível.", true);
}

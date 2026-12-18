import { escapeHtml } from "./util.js?v=20261128";
import { getChess } from "./chess.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import { normUci, toWhite, whiteShare, uciToSan, terminalResult, formatEval } from "./eval.js?v=20261128";

export function createStudyPage(deps) {
  const {
    getGames,
    getMyName,
    myColor,
    outcomeForMe,
    getGameSans,
    parseMovePattern,
    normalizeSan,
    cancelStudy,
    bootEngine,
    getEngine,
    showToast,
    onOpenGame,
    getFilterLine,
  } = deps;

const STUDY_DEPTH = 16;
const STUDY_CONFIRM = 20;
const STUDY_DROP_INACC = 10;
const STUDY_DROP_ERRO = 20;
const STUDY_DROP_CRIT = 30;
const STUDY_KEY = "easy_chess_study_v1";
const STUDY_REPORTS_KEY = "easy_chess_study_reports_v1";
const studyFenCache = new Map();
const studyMoveCache = new Map();
let studySaveWarned = false;
let studySkipSaveId = "";
let studyOpen = false;
let studyPageGen = 0;
let studyFormReady = false;
let studyState = {
  line: "",
  color: "white",
  reportId: null,
  status: "idle",
  progress: "",
  error: "",
  opening: null,
  rows: [],
  common: null,
  focus: null,
  exit: null,
};

function studyReportId(line, color) {
  const norm = String(line || "").replace(/\s+/g, " ").trim().toLowerCase();
  return (color === "black" ? "b:" : "w:") + norm;
}

function exitReportId(color, fen, san) {
  const side = color === "black" ? "b:" : "w:";
  const move = String(san || "").replace(/\s+/g, "").toLowerCase();
  return side + "exit:" + fenPositionKey(fen) + ":" + move;
}

function currentReportId() {
  if (studyState.reportId) return studyState.reportId;
  if (!studyState.line) return "";
  return studyReportId(studyState.line, studyState.color);
}

function formatStudySans(sans) {
  const parts = [];
  (sans || []).forEach((san, index) => {
    if (!san) return;
    const ply = index + 1;
    const num = Math.ceil(ply / 2);
    if (ply % 2 === 1) parts.push(num + ". " + san);
    else parts.push(san);
  });
  return parts.join(" ");
}

function studyResultStamp(state) {
  const groups = (state.common && state.common.groups) || [];
  const rows = state.rows || [];
  const exit = state.exit;
  return JSON.stringify({
    line: state.line,
    color: state.color,
    status: state.common && state.common.status,
    scanned: state.common && state.common.scanned,
    exit: exit ? [exit.kind, exit.san, (exit.book || []).join(",")] : null,
    rows: rows.map((row) => [row.ply, row.san, row.klass, row.loss, row.best]),
    groups: groups.map((group) => [group.gameId, group.ply, group.san, group.klass, group.clean, group.loss, group.best]),
  });
}

function loadStudyReports() {
  try {
    const raw = localStorage.getItem(STUDY_REPORTS_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data.filter((item) => item && item.id && item.line) : [];
  } catch (_) {
    return [];
  }
}

function writeStudyReports(reports) {
  try {
    localStorage.setItem(STUDY_REPORTS_KEY, JSON.stringify(reports));
    return true;
  } catch (_) {
    if (reports.length > 1) {
      try {
        localStorage.setItem(STUDY_REPORTS_KEY, JSON.stringify(reports.slice(0, 1)));
        if (!studySaveWarned) {
          studySaveWarned = true;
          showToast("O navegador ficou sem espaço. Mantive só o relatório mais recente.", true);
        }
        return true;
      } catch (_) {}
    }
    if (!studySaveWarned) {
      studySaveWarned = true;
      showToast("Não coube salvar o relatório neste navegador.", true);
    }
    return false;
  }
}

function writeActivePointer() {
  const reportId = currentReportId();
  if (!reportId) return false;
  try {
    localStorage.setItem(
      STUDY_KEY,
      JSON.stringify({
        reportId,
        focus: studyState.focus || null,
      })
    );
    return true;
  } catch (_) {
    return false;
  }
}

function saveStudyReport(state) {
  const rows = state.rows || [];
  const groups = (state.common && state.common.groups) || [];
  const id = state.reportId || studyReportId(state.line, state.color);
  if (!id || !state.line || (!rows.length && !groups.length)) return false;
  if (studySkipSaveId && studySkipSaveId === id) return false;
  const reports = loadStudyReports();
  const stamp = studyResultStamp(state);
  const prev = reports.find((item) => item.id === id);
  if (prev && prev.stamp === stamp) {
    if (JSON.stringify(prev.focus) !== JSON.stringify(state.focus)) {
      prev.focus = state.focus || null;
      if (!writeStudyReports(reports)) return false;
    }
    return true;
  }
  const report = {
    id,
    stamp,
    line: state.line,
    color: state.color === "black" ? "black" : "white",
    opening: state.opening || null,
    rows,
    common: state.common || null,
    focus: state.focus || null,
    exit: state.exit || null,
    savedAt: Date.now(),
  };
  const ok = writeStudyReports([report, ...reports.filter((item) => item.id !== id)].slice(0, 24));
  if (ok) renderStudyReports();
  return ok;
}

function moveAtPly(game, ply) {
  const index = Number(ply) - 1;
  if (!game || !game.pgn || index < 0) return null;
  const key = game.id + "|" + index;
  if (studyMoveCache.has(key)) return studyMoveCache.get(key);
  let found = null;
  try {
    const chess = getChess();
    if (chess.load_pgn(game.pgn, { sloppy: true })) {
      const move = chess.history({ verbose: true })[index];
      if (move && move.from && move.to && move.san) {
        found = {
          san: move.san,
          uci: move.from + move.to + (move.promotion || ""),
          from: move.from,
          to: move.to,
          color: move.color,
        };
      }
    }
  } catch (_) {}
  studyMoveCache.set(key, found);
  return found;
}

function repairStudyRow(row) {
  if (!row || row.clean) return false;
  let changed = false;
  if ((!row.san || !row.from || !row.to || !row.color) && row.gameId && row.ply) {
    const game = getGames().find((item) => item.id === row.gameId);
    const move = game ? moveAtPly(game, row.ply) : null;
    if (move) {
      if (!row.san) {
        row.san = move.san;
        changed = true;
      }
      if (!row.uci) {
        row.uci = move.uci;
        changed = true;
      }
      if (!row.from) {
        row.from = move.from;
        changed = true;
      }
      if (!row.to) {
        row.to = move.to;
        changed = true;
      }
      if (!row.color) {
        row.color = move.color;
        changed = true;
      }
    }
  }
  if ((!row.bestFrom || !row.bestTo) && row.bestUci) {
    const sq = squaresFromUci(row.bestUci);
    if (sq) {
      if (!row.bestFrom) {
        row.bestFrom = sq.from;
        changed = true;
      }
      if (!row.bestTo) {
        row.bestTo = sq.to;
        changed = true;
      }
    }
  }
  return changed;
}

function repairStudyPayload(data) {
  if (!data) return false;
  let changed = false;
  const rows = [].concat(data.rows || [], (data.common && data.common.groups) || []);
  rows.forEach((row) => {
    if (repairStudyRow(row)) changed = true;
  });
  return changed;
}

function applyStudyReport(report, focus) {
  const rows = Array.isArray(report.rows) ? JSON.parse(JSON.stringify(report.rows)) : [];
  let common = report.common ? JSON.parse(JSON.stringify(report.common)) : null;
  if (common && !studyCommonFresh(common)) common = null;
  if (common && common.status === "running") {
    const groups = common.groups || [];
    if (groups.length < (common.scanned || 0)) common.partial = true;
    common.status = groups.length ? "done" : "empty";
  }
  const nextFocus = focus || report.focus || null;
  const exit = report.exit ? JSON.parse(JSON.stringify(report.exit)) : null;
  studyState = {
    line: report.line || "",
    color: report.color === "black" ? "black" : "white",
    reportId: exit ? report.id : null,
    status: rows.length || (common && common.groups && common.groups.length) ? "done" : "idle",
    progress: "",
    error: "",
    opening: report.opening || null,
    rows,
    common,
    focus: nextFocus && nextFocus.kind === "common" && !common ? null : nextFocus,
    exit,
  };
  repairStudyPayload(studyState);
  if (exit) {
    studyFormReady = true;
    const line = document.getElementById("study-line");
    if (line) line.value = "";
  } else {
    const line = document.getElementById("study-line");
    const color = document.getElementById("study-color");
    if (line && studyState.line) line.value = studyState.line;
    if (color) color.value = studyState.color;
    if (studyState.line) studyFormReady = true;
  }
}

function loadStudySession() {
  let raw = null;
  try {
    raw = localStorage.getItem(STUDY_KEY) || sessionStorage.getItem(STUDY_KEY);
  } catch (_) {}
  if (!raw) return;
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch (_) {
    return;
  }
  if (!data) return;
  if (data.reportId && !Array.isArray(data.rows)) {
    const report = loadStudyReports().find((item) => item.id === data.reportId);
    if (!report) return;
    applyStudyReport(report, data.focus || report.focus);
    saveStudySession();
    return;
  }
  if (!Array.isArray(data.rows) && !(data.common && Array.isArray(data.common.groups))) return;
  applyStudyReport(data, data.focus);
  if (saveStudySession()) {
    try {
      sessionStorage.removeItem(STUDY_KEY);
    } catch (_) {}
  }
}

function saveStudySession() {
  repairStudyPayload(studyState);
  const saved = saveStudyReport(studyState);
  if (!saved) return false;
  const pointed = writeActivePointer();
  if (pointed) {
    try {
      sessionStorage.removeItem(STUDY_KEY);
    } catch (_) {}
  }
  return pointed;
}

function studyWhen(ts) {
  const n = Number(ts);
  if (!n) return "";
  try {
    return new Date(n).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_) {
    return "";
  }
}

function studyReportMeta(report) {
  const side = report.color === "black" ? "Pretas" : "Brancas";
  const groups = (report.common && report.common.groups) || [];
  const scanned = report.common && report.common.scanned != null ? report.common.scanned : groups.length;
  const bad = groups.filter((group) => group && group.klass && group.klass !== "ok" && !group.clean).length;
  const partial = report.common && (report.common.status === "running" || report.common.partial);
  const bits = [];
  if (report.exit) {
    const who = report.exit.kind === "opp" ? "Saída do adversário" : "Saída sua";
    const instead = (report.exit.book || []).filter(Boolean).join(" ou ");
    bits.push(instead ? who + " · em vez de " + instead : who);
  }
  bits.push(side);
  if (scanned) bits.push(scanned + (scanned === 1 ? " partida" : " partidas"));
  if (bad) bits.push(bad + (bad === 1 ? " com imprecisão" : " com imprecisão"));
  else if (groups.length && !partial) bits.push("sem imprecisão");
  if (partial) bits.push("incompleto");
  const when = studyWhen(report.savedAt);
  if (when) bits.push(when);
  return bits.join(" · ");
}

function renderStudyReports() {
  const slot = document.getElementById("study-reports");
  if (!slot) return;
  const reports = loadStudyReports();
  if (!reports.length) {
    slot.innerHTML =
      '<p class="study-muted">Nenhum relatório salvo ainda. Quando a análise termina, ele fica neste navegador para abrir de novo sem o motor.</p>';
    return;
  }
  const currentId = currentReportId();
  const items = reports
    .map((report, index) => {
      const same = report.id === currentId;
      const running = same && studyState.status === "running";
      const opened = same && studyState.status === "done";
      const meta = studyReportMeta(report);
      const openLabel = opened ? "Aberto" : running ? "Analisando" : "Abrir";
      return `<div class="study-report${opened ? " on" : ""}">
        <div>
          <strong>${escapeHtml(report.line || "Formação")}</strong>
          <p class="study-muted">${escapeHtml(meta)}</p>
        </div>
        <div class="study-report-actions">
          <button type="button" data-study-open="${index}" ${opened || running ? "disabled" : ""}>${openLabel}</button>
          <button type="button" data-study-delete="${index}">Apagar</button>
        </div>
      </div>`;
    })
    .join("");
  const drillCount = drillItemsFrom(reports).length;
  const drillBtn = drillCount
    ? `<div><button type="button" class="primary" data-drill="all" ${studyRunning() ? "disabled" : ""}>Treinar com todos os relatórios (${drillCount})</button></div>`
    : "";
  slot.innerHTML = `<div class="study-list">
    <h3>Relatórios salvos</h3>
    <p class="study-muted">Ficam neste navegador. Abrir mostra o estudo na hora, sem rodar o motor de novo.</p>
    ${drillBtn}
    ${items}
  </div>`;
}

function openStudyReport(index) {
  const report = loadStudyReports()[index];
  if (!report) return;
  studyPageGen++;
  applyStudyReport(report, report.focus);
  saveStudySession();
  renderStudy();
  showToast("Relatório aberto, sem analisar de novo.");
}

function deleteStudyReport(index) {
  const reports = loadStudyReports();
  const report = reports[index];
  if (!report) return;
  const label = report.line || "esta formação";
  if (!window.confirm('Apagar o relatório de "' + label + '"? Para estudar de novo, a análise precisa rodar outra vez.')) return;
  reports.splice(index, 1);
  writeStudyReports(reports);
  if (currentReportId() === report.id) {
    studySkipSaveId = report.id;
    try {
      localStorage.removeItem(STUDY_KEY);
    } catch (_) {}
  }
  renderStudyReports();
  showToast("Relatório apagado.");
}

function studyRunning() {
  return studyState.status === "running";
}

function syncStudyForm() {
  const line = document.getElementById("study-line");
  const color = document.getElementById("study-color");
  const go = document.getElementById("study-go");
  const stop = document.getElementById("study-stop");
  if (!studyFormReady && line) {
    if (studyState.line) line.value = studyState.line;
    else if (getFilterLine()) line.value = getFilterLine();
    if (color) color.value = studyState.color || "white";
    studyFormReady = true;
  }
  if (go) go.disabled = studyRunning();
  if (stop) stop.hidden = !studyRunning();
}

function paintStudyProgress() {
  const el = document.getElementById("study-progress");
  if (!el) return;
  el.textContent = studyState.error || studyState.progress || "";
  el.classList.toggle("is-error", !!studyState.error);
}

function studyCacheGet(fen, depth) {
  for (let d = depth + 8; d >= depth; d--) {
    const hit = studyFenCache.get(d + "|" + fen);
    if (hit && (hit.terminal || (hit.depth || 0) >= depth - 1)) return hit;
  }
  return null;
}

async function analyzeFenAt(fen, depth, gen) {
  const cached = studyCacheGet(fen, depth);
  if (cached) return cached;
  const terminal = terminalResult(fen);
  if (terminal) {
    studyFenCache.set(depth + "|" + fen, terminal);
    return terminal;
  }
  if (gen !== studyPageGen) return { discarded: true };
  const result = await getEngine().analyze(fen, { depth });
  if (result && !result.discarded && (result.depth || 0) >= depth - 1) {
    studyFenCache.set(depth + "|" + fen, result);
  }
  if (gen !== studyPageGen) return { discarded: true };
  return result;
}

function classFromDrop(drop) {
  if (drop >= STUDY_DROP_CRIT) return "critico";
  if (drop >= STUDY_DROP_ERRO) return "erro";
  if (drop >= STUDY_DROP_INACC) return "imprecisao";
  return "ok";
}

function nearStudyThreshold(drop) {
  return [STUDY_DROP_INACC, STUDY_DROP_ERRO, STUDY_DROP_CRIT].some((edge) => Math.abs(drop - edge) <= 3);
}

function squaresFromUci(uci) {
  const u = normUci(uci);
  if (u.length < 4) return null;
  return { from: u.slice(0, 2), to: u.slice(2, 4) };
}

function fenPositionKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

function studyKlassName(klass) {
  if (klass === "imprecisao") return "imprecisão";
  if (klass === "critico") return "crítico";
  if (klass === "erro") return "erro";
  return "ok";
}

function studyTagText(item) {
  if (!item || item.klass === "ok") return "ok";
  if (item.wmateAfter != null && item.wmateAfter !== 0) return studyKlassName(item.klass) + " · mate";
  return studyKlassName(item.klass) + " · " + (item.loss / 100).toFixed(1);
}

function plyLabel(ply, san) {
  const n = Math.ceil((Number(ply) || 0) / 2);
  const text = san ? String(san) : "—";
  if ((Number(ply) || 0) % 2 === 1) return n + ". " + text;
  return n + "... " + text;
}

function isUserStudyRow(row, color) {
  if (!row) return false;
  return color === "black" ? row.color === "b" : row.color === "w";
}

function userStudyRows(color) {
  return (studyState.rows || []).filter((row) => isUserStudyRow(row, color || studyState.color));
}

function badUserRows() {
  return userStudyRows().filter((row) => row.klass !== "ok");
}

function playStudyLine(raw) {
  const pattern = parseMovePattern(raw);
  if (!pattern) return { error: "Escreva a formação. Exemplo: 1. d4 d5 2. Bf4" };
  if (pattern.error) return { error: pattern.error };
  if (!pattern.numbered) return { error: "Numere a linha desde o lance 1. Exemplo: 1. d4 d5 2. Bf4" };
  const steps = pattern.steps.filter((step) => step.san !== "*").sort((a, b) => a.ply - b.ply);
  if (!steps.length) return { error: "Não encontrei lances nessa formação." };
  if (steps.length > 40) return { error: "Nesta tela a formação vai até 20 lances completos." };
  if (steps[0].ply !== 1) return { error: "A formação precisa começar no lance 1." };
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].ply !== i + 1) return { error: "A formação precisa ser contínua, sem pular lances." };
  }
  const chess = new Chess();
  const positions = [{ fen: chess.fen(), san: null, uci: null, from: null, to: null, color: null }];
  for (const step of steps) {
    let move = null;
    try {
      move = chess.move(step.san, { sloppy: true });
    } catch (_) {
      move = null;
    }
    if (!move) return { error: "Lance ilegal nessa posição: " + step.san };
    positions.push({
      fen: chess.fen(),
      san: move.san,
      uci: move.from + move.to + (move.promotion || ""),
      from: move.from,
      to: move.to,
      color: move.color,
    });
  }
  return { positions, sans: positions.slice(1).map((pos) => pos.san) };
}

function judgeStudyMove(prevPos, curPos, prevInfo, curInfo, depth, confirmed, ply) {
  const prevFen = prevPos.fen;
  const before = toWhite(prevInfo, prevFen);
  const after = toWhite(curInfo, curPos.fen);
  const moverWhite = prevFen.split(" ")[1] !== "b";
  const wpBefore = moverWhite ? whiteShare(before.wcp) : 100 - whiteShare(before.wcp);
  const wpAfter = moverWhite ? whiteShare(after.wcp) : 100 - whiteShare(after.wcp);
  let drop = Math.max(0, Math.round((wpBefore - wpAfter) * 10) / 10);
  const moverBefore = moverWhite ? before.wcp : -before.wcp;
  const moverAfter = moverWhite ? after.wcp : -after.wcp;
  let loss = Math.max(0, Math.round(moverBefore - moverAfter));
  const playedUci = curPos.uci;
  const playedIsBest = playedUci && prevInfo.bestUci && normUci(playedUci) === normUci(prevInfo.bestUci);
  let onlyMove = false;
  try {
    onlyMove = new Chess(prevFen).moves().length <= 1;
  } catch (_) {}
  if (playedIsBest || onlyMove) {
    drop = 0;
    loss = 0;
  }
  const bestUci = prevInfo.bestUci || null;
  const bestSq = squaresFromUci(bestUci);
  return {
    ply,
    san: curPos.san,
    uci: playedUci,
    from: curPos.from,
    to: curPos.to,
    color: curPos.color,
    best: bestUci ? uciToSan(prevFen, bestUci) : null,
    bestUci,
    bestFrom: bestSq ? bestSq.from : null,
    bestTo: bestSq ? bestSq.to : null,
    loss,
    drop,
    klass: playedIsBest || onlyMove ? "ok" : classFromDrop(drop),
    depth: Math.min(prevInfo.depth || depth, curInfo.depth || depth),
    confirmed: !!confirmed,
    wpBefore,
    wpAfter,
    wcpBefore: Math.round(before.wcp),
    wcpAfter: Math.round(after.wcp),
    wmateBefore: before.wmate,
    wmateAfter: after.wmate,
    fenBefore: prevFen,
    onlyMove,
  };
}

function studyExplain(row) {
  const title = plyLabel(row.ply, row.san);
  const evalTxt =
    formatEval(row.wcpBefore, row.wmateBefore) + " → " + formatEval(row.wcpAfter, row.wmateAfter);
  if (row.onlyMove) return title + " é o único lance legal.";
  if (row.klass === "ok") {
    if (row.best && row.best === row.san) {
      return title + " é o lance do motor. A avaliação fica em " + formatEval(row.wcpAfter, row.wmateAfter) + ".";
    }
    return title + " mantém a posição. Avaliação " + evalTxt + ". O motor indica " + (row.best || "—") + ".";
  }
  const pawns = (Math.max(0, row.loss) / 100).toFixed(1);
  const mine = isUserStudyRow(row, studyState.color);
  const who = mine ? "A sua chance de vitória" : "A chance de quem jogou";
  const mate = row.wmateAfter != null && row.wmateAfter !== 0;
  const change = mate
    ? who + " vai de " + Math.round(row.wpBefore) + "% para " + Math.round(row.wpAfter) + "%."
    : who +
      " vai de " +
      Math.round(row.wpBefore) +
      "% para " +
      Math.round(row.wpAfter) +
      "% (cerca de " +
      pawns +
      " peões).";
  return (
    title +
    " é " +
    studyKlassName(row.klass) +
    ". Lance jogado: " +
    (row.san || "—") +
    ". Lance do motor: " +
    (row.best || "—") +
    ". Avaliação " +
    evalTxt +
    ". " +
    change
  );
}

function studySummary() {
  const mine = userStudyRows();
  const count = (klass) => mine.filter((row) => row.klass === klass).length;
  const bits = [];
  const imp = count("imprecisao");
  const erro = count("erro");
  const crit = count("critico");
  if (imp) bits.push(imp + (imp === 1 ? " imprecisão" : " imprecisões"));
  if (erro) bits.push(erro + (erro === 1 ? " erro" : " erros"));
  if (crit) bits.push(crit + (crit === 1 ? " crítico" : " críticos"));
  const side = studyState.color === "black" ? "pretas" : "brancas";
  const head = bits.length
    ? "Nos seus lances de " + side + ": " + bits.join(", ") + "."
    : "Nenhum lance seu de " + side + " chegou a imprecisão, erro ou crítico.";
  return { mine, head, bad: mine.filter((row) => row.klass !== "ok") };
}

function focusedStudyRow() {
  const focus = studyState.focus;
  if (!focus) return null;
  if (focus.kind === "line") return (studyState.rows || []).find((row) => row.ply === focus.ply) || null;
  if (focus.kind === "common") {
    const groups = (studyState.common && studyState.common.groups) || [];
    return groups[focus.index] || null;
  }
  return null;
}

function studyCommonFresh(common) {
  const groups = common && common.groups;
  if (!Array.isArray(groups) || !groups.length) return true;
  return groups.every((group) => group && (group.gameId || group.clean));
}

function studyGroups() {
  return (studyState.common && studyState.common.groups) || [];
}

function gameFirstErrors() {
  return studyGroups()
    .map((group, index) => ({ group, index }))
    .filter((item) => item.group && item.group.klass && item.group.klass !== "ok" && !item.group.clean);
}

function studyOpponent(group) {
  if (!group) return "";
  if (group.opponent) return group.opponent;
  return studyState.color === "black" ? group.white || "" : group.black || "";
}

function studyGamesBlock() {
  const common = studyState.common;
  if (!common) return "";
  const side = studyState.color === "black" ? "pretas" : "brancas";
  const exit = studyState.exit;
  const follow = exit
    ? "A partir da saída, os seus lances seguem até a primeira imprecisão, erro ou crítico."
    : "A partir da formação, os seus lances seguem até a primeira imprecisão, erro ou crítico.";
  let body = "";
  if (common.status === "running" && !studyGroups().length) {
    body = '<p class="study-empty">Seguindo cada partida até a primeira imprecisão sua.</p>';
  } else if (common.status === "empty") {
    body = exit
      ? '<p class="study-empty">Nenhuma partida sua de ' +
        side +
        " saiu com " +
        escapeHtml(exit.san || "esse lance") +
        " nesta posição.</p>"
      : common.named
        ? '<p class="study-empty">Nenhuma partida sua de ' + side + " segue essa formação.</p>"
        : '<p class="study-empty">Nenhuma partida salva segue essa formação. Preencha o seu nome no topo para a busca ficar só nas suas.</p>';
  } else if (!studyGroups().length) {
    body = '<p class="study-empty">Nenhuma partida entrou nessa continuação.</p>';
  } else {
    body = studyGroups()
      .map((group, index) => {
        const on = studyState.focus && studyState.focus.kind === "common" && studyState.focus.index === index;
        const who = studyOpponent(group);
        const head = "Partida #" + (group.number || "—") + (who ? " · " + who : "");
        const detail = group.clean
          ? "sem imprecisão"
          : plyLabel(group.ply, group.san) + " · motor " + (group.best || "—");
        const tag = group.clean
          ? '<span class="study-tag ok">ok</span>'
          : `<span class="study-tag ${group.klass}">${studyTagText(group)}</span>`;
        const result = group.resultLabel ? " · " + group.resultLabel : "";
        return `<button type="button" class="study-row${on ? " on" : ""}" data-study-common="${index}"><span>${escapeHtml(head + result)}<br>${escapeHtml(detail)}</span>${tag}</button>`;
      })
      .join("");
  }
  const nameNote =
    exit || common.named
      ? ""
      : '<p class="study-muted">Sem o seu nome no campo Eu, a busca olhou todas as partidas com essa linha.</p>';
  const found = gameFirstErrors().length;
  const scanned = common.scanned || 0;
  const running = common.status === "running";
  let tail = "";
  if (!running) {
    tail = found
      ? found + (found === 1 ? " tem uma primeira imprecisão." : " têm uma primeira imprecisão.")
      : "Nenhuma continuação chegou a imprecisão.";
  } else if (found) {
    tail = found + (found === 1 ? " já tem uma primeira imprecisão." : " já têm uma primeira imprecisão.");
  }
  const lead = scanned
    ? scanned + (scanned === 1 ? " partida." : " partidas.") + (tail ? " " + tail : "")
    : "";
  return `
    <div class="study-list">
      <h3>Continuação de cada partida</h3>
      ${lead ? `<p class="study-muted">${escapeHtml(lead)} ${escapeHtml(follow)}</p>` : `<p class="study-muted">${escapeHtml(follow)}</p>`}
      ${nameNote}
      ${body}
    </div>`;
}

function ensureStudySlots() {
  const body = document.getElementById("study-body");
  if (!body) return;
  if (!document.getElementById("study-main")) {
    body.innerHTML = '<div id="study-main"></div><div id="study-common"></div>';
  }
}

function renderStudyBoard(row) {
  const board = document.getElementById("study-board");
  if (!board || !row) return;
  const played = row.from && row.to ? { from: row.from, to: row.to } : null;
  const alternate =
    row.klass !== "ok" &&
    row.bestFrom &&
    row.bestTo &&
    (row.bestFrom !== row.from || row.bestTo !== row.to)
      ? { from: row.bestFrom, to: row.bestTo }
      : null;
  const marks = row.klass === "ok" ? null : { bad: played, good: alternate };
  const highlight = row.klass === "ok" ? played : null;
  renderBoard(board, row.fenBefore, highlight, studyState.color === "black" ? "black" : "white", marks);
}

function exitSummary() {
  const bad = gameFirstErrors().map((item) => item.group);
  const count = (klass) => bad.filter((group) => group.klass === klass).length;
  const bits = [];
  const imp = count("imprecisao");
  const erro = count("erro");
  const crit = count("critico");
  if (imp) bits.push(imp + (imp === 1 ? " imprecisão" : " imprecisões"));
  if (erro) bits.push(erro + (erro === 1 ? " erro" : " erros"));
  if (crit) bits.push(crit + (crit === 1 ? " crítico" : " críticos"));
  const scanned = (studyState.common && studyState.common.scanned) || 0;
  const running = studyState.common && studyState.common.status === "running";
  if (running && !studyGroups().length) return { head: "O motor está seguindo as partidas que saíram aqui." };
  if (bits.length) return { head: "Depois da saída, nos seus lances: " + bits.join(", ") + "." };
  if (scanned && !running) {
    return {
      head:
        scanned === 1
          ? "Nessa partida, nenhum lance seu depois da saída chegou a imprecisão, erro ou crítico."
          : "Em " + scanned + " partidas, nenhum lance seu depois da saída chegou a imprecisão, erro ou crítico.",
    };
  }
  if (scanned && running) return { head: "Depois da saída, o motor ainda está nas partidas." };
  return { head: "Nenhuma partida nessa saída." };
}

function renderExitMain(slot) {
  const exit = studyState.exit;
  if (!exit) return;
  const who = exit.kind === "opp" ? "O adversário saiu" : "Você saiu";
  const instead = (exit.book || []).filter(Boolean).join(" ou ") || "a linha";
  const context = who + " com " + (exit.san || "—") + ", em vez de " + instead + ".";
  const side = studyState.color === "black" ? "pretas" : "brancas";
  const opening = studyState.opening
    ? (studyState.opening.eco ? studyState.opening.eco + " · " : "") + (studyState.opening.name || "")
    : "";
  const summary = exitSummary();
  const errors = gameFirstErrors();
  const groups = studyGroups();
  const focused = focusedStudyRow();
  const row = focused || (errors[0] && errors[0].group) || groups[0] || null;
  const navPos = errors.findIndex(
    (item) => studyState.focus && studyState.focus.kind === "common" && studyState.focus.index === item.index
  );
  const showGood = row && !row.clean && row.best && row.klass !== "ok" && row.best !== row.san;
  const drillHere = studyRunning() ? 0 : drillItemsFrom([studyState]).length;
  let card = "";
  if (row && !row.clean && row.klass) {
    const kicker =
      "Partida #" +
      (row.number || "—") +
      (studyOpponent(row) ? " · vs " + studyOpponent(row) : "") +
      " · primeira " +
      studyKlassName(row.klass) +
      " depois da saída · profundidade " +
      (row.depth || STUDY_DEPTH) +
      (row.confirmed ? ", conferido" : "");
    const openBtn = row.gameId
      ? `<div class="study-games"><button type="button" data-open-game="${escapeHtml(row.gameId)}" data-open-ply="${row.ply || row.openPly || 0}">Abrir partida #${escapeHtml(row.number || "—")}</button></div>`
      : "";
    card = `<article class="study-card k-${row.klass}">
        <p class="study-kicker">${escapeHtml(kicker)}</p>
        <h3>${escapeHtml(plyLabel(row.ply, row.san))}</h3>
        <p class="study-explain">${escapeHtml(studyExplain(row))}</p>
        ${openBtn}
      </article>`;
  } else if (row && row.clean) {
    const kicker =
      "Partida #" +
      (row.number || "—") +
      (studyOpponent(row) ? " · vs " + studyOpponent(row) : "") +
      " · sem imprecisão";
    const openBtn = row.gameId
      ? `<div class="study-games"><button type="button" data-open-game="${escapeHtml(row.gameId)}" data-open-ply="${row.openPly || 0}">Abrir partida #${escapeHtml(row.number || "—")}</button></div>`
      : "";
    card = `<article class="study-card k-ok">
        <p class="study-kicker">${escapeHtml(kicker)}</p>
        <h3>Sem imprecisão</h3>
        <p class="study-explain">Depois da saída, nenhum lance seu chegou a imprecisão, erro ou crítico.</p>
        ${openBtn}
      </article>`;
  } else if (studyRunning()) {
    card = `<article class="study-card"><p class="study-explain">O motor está na posição da saída e segue cada lance seu até a primeira imprecisão.</p></article>`;
  }
  const navHtml = errors.length
    ? `<div class="controls">
        <button type="button" id="study-prev" ${navPos <= 0 ? "disabled" : ""}>Anterior</button>
        <span>${escapeHtml(navPos >= 0 ? "Partida " + (navPos + 1) + " de " + errors.length : "Primeira imprecisão")}</span>
        <button type="button" id="study-next" ${navPos >= errors.length - 1 ? "disabled" : ""}>Próximo</button>
      </div>`
    : "";
  slot.innerHTML = `
    <div class="study-layout">
      <div class="study-board-col">
        <div class="board-wrap" id="study-board"></div>
        ${
          showGood
            ? `<p class="study-keys"><span><i class="sq-key bad"></i>jogado ${escapeHtml(row.san || "—")}</span><span><i class="sq-key good"></i>motor ${escapeHtml(row.best || "—")}</span></p>`
            : ""
        }
        ${navHtml}
      </div>
      <div>
        <div class="study-summary">
          <h3>${escapeHtml(summary.head)}</h3>
          <p class="study-muted">${escapeHtml(context)} Você de ${side}.</p>
          ${studyState.line ? `<p class="study-muted">${escapeHtml(studyState.line)}</p>` : ""}
          ${opening ? `<p class="study-muted">${escapeHtml(opening)}</p>` : ""}
          <p class="study-muted">O motor começa no lance da saída e para no primeiro erro seu, depois que a linha do repertório acabou. Imprecisão a partir de 10 pontos, erro a partir de 20, crítico a partir de 30. Profundidade ${STUDY_DEPTH}.</p>
          ${drillHere ? `<div class="study-drill-start"><button type="button" class="primary" data-drill="current">Treinar esta saída (${drillHere})</button></div>` : ""}
        </div>
        ${card}
        ${studyGamesBlock()}
      </div>
    </div>`;
  if (row && row.fenBefore && !row.clean) renderStudyBoard(row);
  else if (exit.fen) {
    const board = document.getElementById("study-board");
    if (board) renderBoard(board, exit.fen, null, studyState.color === "black" ? "black" : "white", null);
  }
}

function renderStudyMain() {
  ensureStudySlots();
  const slot = document.getElementById("study-main");
  if (!slot) return;
  if (studyState.exit) {
    renderExitMain(slot);
    return;
  }
  if (!studyState.rows.length) {
    slot.innerHTML = studyRunning()
      ? '<p class="study-empty">O motor está calculando a formação. Cada posição leva alguns segundos.</p>'
      : '<p class="study-empty">O resumo da formação aparece aqui. Em cada partida, a continuação segue até a primeira imprecisão sua.</p>';
    return;
  }
  const summary = studySummary();
  const row = focusedStudyRow() || summary.bad[0] || summary.mine[0] || studyState.rows[0];
  const bad = summary.bad;
  const badIndex = row ? bad.findIndex((item) => item.ply === row.ply && studyState.focus && studyState.focus.kind === "line") : -1;
  const opening = studyState.opening
    ? escapeHtml((studyState.opening.eco ? studyState.opening.eco + " · " : "") + (studyState.opening.name || ""))
    : "";
  const confirmed = studyState.rows.some((item) => item.confirmed);
  const side = studyState.color === "black" ? "pretas" : "brancas";
  const theirs = studyState.rows.filter((item) => !isUserStudyRow(item, studyState.color) && item.klass !== "ok");
  const theirNote = theirs.length
    ? "Do outro lado: " +
      theirs.map((item) => plyLabel(item.ply, item.san) + " (" + studyKlassName(item.klass) + ")").join(", ") +
      "."
    : "Do outro lado, nenhum lance passou de ok.";
  const showGood = row && !row.clean && row.best && row.klass !== "ok" && row.best !== row.san;
  const gameErrors = gameFirstErrors();
  const onGame = !!(studyState.focus && studyState.focus.kind === "common");
  const useGameNav = onGame || !bad.length;
  const drillHere = drillItemsFrom([studyState]).length;
  const navPos = useGameNav
    ? gameErrors.findIndex(
        (item) => studyState.focus && studyState.focus.kind === "common" && studyState.focus.index === item.index
      )
    : -1;
  const kicker = !row
    ? ""
    : row.clean
      ? "Partida #" +
        (row.number || "—") +
        (studyOpponent(row) ? " · vs " + studyOpponent(row) : "") +
        " · sem imprecisão"
      : onGame
        ? "Partida #" +
          (row.number || "—") +
          (studyOpponent(row) ? " · vs " + studyOpponent(row) : "") +
          " · primeira " +
          studyKlassName(row.klass) +
          " · profundidade " +
          (row.depth || STUDY_DEPTH) +
          (row.confirmed ? ", conferido" : "")
        : "Lance " +
          row.ply +
          " · " +
          studyKlassName(row.klass) +
          " · profundidade " +
          (row.depth || STUDY_DEPTH) +
          (row.confirmed ? ", conferido" : "");
  const openBtn =
    row && row.gameId
      ? `<div class="study-games"><button type="button" data-open-game="${escapeHtml(row.gameId)}" data-open-ply="${row.ply || row.openPly || 0}">Abrir partida #${escapeHtml(row.number || "—")}</button></div>`
      : "";
  const card = !row
    ? ""
    : row.clean
      ? `<article class="study-card k-ok">
          <p class="study-kicker">${escapeHtml(kicker)}</p>
          <h3>Sem imprecisão</h3>
          <p class="study-explain">Depois da formação, nenhum lance seu chegou a imprecisão, erro ou crítico.</p>
          ${openBtn}
        </article>`
      : `<article class="study-card k-${row.klass}">
          <p class="study-kicker">${escapeHtml(kicker)}</p>
          <h3>${escapeHtml(plyLabel(row.ply, row.san))}</h3>
          <p class="study-explain">${escapeHtml(studyExplain(row))}</p>
          ${openBtn}
        </article>`;
  const navHtml = useGameNav
    ? gameErrors.length
      ? `<div class="controls">
          <button type="button" id="study-prev" ${navPos <= 0 ? "disabled" : ""}>Anterior</button>
          <span>${escapeHtml(navPos >= 0 ? "Partida " + (navPos + 1) + " de " + gameErrors.length : "Primeira imprecisão")}</span>
          <button type="button" id="study-next" ${navPos >= gameErrors.length - 1 ? "disabled" : ""}>Próximo</button>
        </div>`
      : ""
    : bad.length
      ? `<div class="controls">
          <button type="button" id="study-prev" ${badIndex <= 0 ? "disabled" : ""}>Anterior</button>
          <span>${escapeHtml(badIndex >= 0 ? studyKlassName(bad[badIndex].klass) + " " + (badIndex + 1) + " de " + bad.length : "Erros da linha")}</span>
          <button type="button" id="study-next" ${badIndex >= bad.length - 1 ? "disabled" : ""}>Próximo</button>
        </div>`
      : "";
  slot.innerHTML = `
    <div class="study-layout">
      <div class="study-board-col">
        <div class="board-wrap" id="study-board"></div>
        ${
          showGood
            ? `<p class="study-keys"><span><i class="sq-key bad"></i>jogado ${escapeHtml(row.san || "—")}</span><span><i class="sq-key good"></i>motor ${escapeHtml(row.best || "—")}</span></p>`
            : ""
        }
        ${navHtml}
      </div>
      <div>
        <div class="study-summary">
          <h3>${escapeHtml(summary.head)}</h3>
          ${opening ? `<p class="study-muted">${opening}</p>` : ""}
          <p class="study-muted">Régua desta tela, pela chance de vitória: imprecisão a partir de 10 pontos, erro a partir de 20, crítico a partir de 30. Profundidade ${STUDY_DEPTH}${confirmed ? ", com conferência na " + STUDY_CONFIRM + " quando o lance fica perto de um limite" : ""}. ${escapeHtml(theirNote)}</p>
          ${drillHere && !studyRunning() ? `<div class="study-drill-start"><button type="button" class="primary" data-drill="current">Treinar esta formação (${drillHere})</button></div>` : ""}
        </div>
        ${card}
        <div class="study-list">
          <h3>Formação, seus lances de ${side}</h3>
          ${summary.mine
            .map(
              (item) =>
                `<button type="button" class="study-move${studyState.focus && studyState.focus.kind === "line" && studyState.focus.ply === item.ply ? " on" : ""}" data-study-ply="${item.ply}"><span>${escapeHtml(plyLabel(item.ply, item.san))}</span><span class="study-tag ${item.klass}">${studyTagText(item)}</span></button>`
            )
            .join("")}
        </div>
        ${studyGamesBlock()}
      </div>
    </div>`;
  if (row && row.fenBefore && !row.clean) renderStudyBoard(row);
}

function renderStudyCommon() {
  ensureStudySlots();
  const slot = document.getElementById("study-common");
  if (slot) slot.innerHTML = "";
}

function renderStudy() {
  syncStudyForm();
  paintStudyProgress();
  renderStudyReports();
  renderStudyMain();
  renderStudyCommon();
  renderDrill();
}

function stepStudy(dir) {
  const gameBad = gameFirstErrors();
  const onGame = studyState.focus && studyState.focus.kind === "common";
  if ((onGame || !badUserRows().length) && gameBad.length) {
    let pos = gameBad.findIndex(
      (item) => studyState.focus && studyState.focus.kind === "common" && studyState.focus.index === item.index
    );
    if (pos < 0) pos = dir > 0 ? -1 : 0;
    pos = Math.max(0, Math.min(gameBad.length - 1, pos + dir));
    studyState.focus = { kind: "common", index: gameBad[pos].index };
    renderStudyMain();
    saveStudySession();
    return;
  }
  const bad = badUserRows();
  if (!bad.length) return;
  let idx = bad.findIndex(
    (row) => studyState.focus && studyState.focus.kind === "line" && studyState.focus.ply === row.ply
  );
  if (idx < 0) idx = dir > 0 ? -1 : 0;
  idx = Math.max(0, Math.min(bad.length - 1, idx + dir));
  studyState.focus = { kind: "line", ply: bad[idx].ply };
  renderStudyMain();
  saveStudySession();
}

function openStudyGame(id, ply) {
  onOpenGame(id, ply);
}

async function confirmStudyMove(prevPos, curPos, row, gen, ply) {
  if (row.onlyMove || !nearStudyThreshold(row.drop)) return row;
  studyState.progress = "Conferindo um lance perto do limite · profundidade " + STUDY_CONFIRM;
  paintStudyProgress();
  const before = await analyzeFenAt(prevPos.fen, STUDY_CONFIRM, gen);
  if (gen !== studyPageGen || !before || before.discarded) return null;
  const after = await analyzeFenAt(curPos.fen, STUDY_CONFIRM, gen);
  if (gen !== studyPageGen || !after || after.discarded) return null;
  const played = {
    fen: curPos && curPos.fen,
    san: (curPos && curPos.san) || row.san,
    uci: (curPos && curPos.uci) || row.uci,
    from: (curPos && curPos.from) || row.from,
    to: (curPos && curPos.to) || row.to,
    color: (curPos && curPos.color) || row.color,
  };
  const judged = judgeStudyMove(prevPos, played, before, after, STUDY_CONFIRM, true, ply);
  if (!judged.san) judged.san = played.san;
  if (!judged.uci) judged.uci = played.uci;
  if (!judged.from) judged.from = played.from;
  if (!judged.to) judged.to = played.to;
  if (!judged.color) judged.color = played.color;
  return judged;
}

async function firstErrorInGame(game, prefixLen, color, gen) {
  let chess;
  try {
    chess = getChess();
    if (!chess.load_pgn(game.pgn, { sloppy: true })) return { skip: true };
  } catch (_) {
    return { skip: true };
  }
  const hist = chess.history({ verbose: true });
  chess.reset();
  const opponent = color === "black" ? game.white || "" : game.black || "";
  const resultLabel = outcomeForMe(game).label;
  const base = {
    gameId: game.id,
    number: game.number,
    white: game.white,
    black: game.black,
    opponent,
    resultLabel,
    openPly: prefixLen,
  };
  for (let i = 0; i < hist.length && i < 200; i++) {
    const move = hist[i];
    const fenBefore = chess.fen();
    chess.move(move);
    const fenAfter = chess.fen();
    if (i < prefixLen) continue;
    const userMove = (color === "white" && move.color === "w") || (color === "black" && move.color === "b");
    if (!userMove) continue;
    if (gen !== studyPageGen) return { aborted: true };
    studyState.progress =
      "Partida " +
      (game.number || "—") +
      " · " +
      plyLabel(i + 1, move.san) +
      " · profundidade " +
      STUDY_DEPTH;
    paintStudyProgress();
    const uci = move.from + move.to + (move.promotion || "");
    const beforeInfo = await analyzeFenAt(fenBefore, STUDY_DEPTH, gen);
    if (gen !== studyPageGen || !beforeInfo || beforeInfo.discarded) return { aborted: true };
    const afterInfo = await analyzeFenAt(fenAfter, STUDY_DEPTH, gen);
    if (gen !== studyPageGen || !afterInfo || afterInfo.discarded) return { aborted: true };
    let row = judgeStudyMove(
      { fen: fenBefore },
      { fen: fenAfter, san: move.san, uci, from: move.from, to: move.to, color: move.color },
      beforeInfo,
      afterInfo,
      STUDY_DEPTH,
      false,
      i + 1
    );
    const checked = await confirmStudyMove(
      { fen: fenBefore },
      { fen: fenAfter, san: move.san, uci, from: move.from, to: move.to, color: move.color },
      row,
      gen,
      i + 1
    );
    if (gen !== studyPageGen || !checked) return { aborted: true };
    row = checked;
    if (!row.san) row.san = move.san;
    if (!row.uci) row.uci = uci;
    if (!row.from) row.from = move.from;
    if (!row.to) row.to = move.to;
    if (!row.color) row.color = move.color;
    if (row.klass !== "ok") {
      return Object.assign(row, base, { openPly: i + 1 });
    }
  }
  return Object.assign({ clean: true }, base);
}

async function runStudyGames(gen, positions, prev) {
  const prefix = positions.slice(1).map((pos) => normalizeSan(pos.san));
  const color = studyState.color;
  const named = !!(getMyName() || "").trim();
  const pool = getGames().filter((game) => {
    const sans = getGameSans(game).map(normalizeSan);
    if (prefix.some((san, index) => sans[index] !== san)) return false;
    if (named) return myColor(game) === color;
    return true;
  });
  const known = new Map();
  let focusGameId = null;
  if (prev && prev.common && studyCommonFresh(prev.common)) {
    const prevGroups = prev.common.groups || [];
    prevGroups.forEach((group) => {
      if (group && group.gameId) known.set(group.gameId, group);
    });
    if (prev.focus && prev.focus.kind === "common" && prevGroups[prev.focus.index]) {
      focusGameId = prevGroups[prev.focus.index].gameId;
    }
  }
  studyState.common = {
    status: pool.length ? "running" : "empty",
    groups: [],
    scanned: pool.length,
    named,
  };
  renderStudyMain();
  if (!pool.length) {
    studyState.status = "done";
    studyState.progress = "";
    paintStudyProgress();
    saveStudySession();
    syncStudyForm();
    return;
  }
  const fresh = pool.filter((game) => !known.has(game.id)).length;
  if (fresh && fresh < pool.length) {
    studyState.progress =
      pool.length - fresh + " partidas já estavam analisadas. Faltam " + fresh + ".";
    paintStudyProgress();
  }
  if (fresh) await bootEngine();
  if (gen !== studyPageGen) return;
  const found = [];
  for (let i = 0; i < pool.length; i++) {
    if (gen !== studyPageGen) return;
    let hit = known.get(pool[i].id);
    if (hit) {
      hit = JSON.parse(JSON.stringify(hit));
    } else {
      hit = await firstErrorInGame(pool[i], prefix.length, color, gen);
      if (!hit || hit.aborted || gen !== studyPageGen) return;
      if (hit.skip) continue;
    }
    found.push(hit);
    studyState.common.groups = found.slice();
    if (focusGameId && hit.gameId === focusGameId) {
      studyState.focus = { kind: "common", index: found.length - 1 };
    } else if (hit.klass && hit.klass !== "ok" && !hit.clean && (!studyState.focus || studyState.focus.kind === "line")) {
      studyState.focus = { kind: "common", index: found.length - 1 };
    }
    if (!known.has(pool[i].id)) {
      renderStudyMain();
      saveStudySession();
    }
  }
  if (gen !== studyPageGen) return;
  studyState.common.groups = found;
  const errors = found.filter((item) => item.klass && item.klass !== "ok" && !item.clean);
  studyState.common.status = "done";
  studyState.status = "done";
  studyState.progress = fresh ? "" : "Nenhuma partida nova nessa formação. Relatório salvo reaproveitado.";
  if (errors.length && (!studyState.focus || studyState.focus.kind === "line")) {
    const index = found.indexOf(errors[0]);
    studyState.focus = { kind: "common", index };
  }
  paintStudyProgress();
  syncStudyForm();
  renderStudyMain();
  saveStudySession();
}

function reusableStudyRows(prev, positions) {
  if (!prev || !Array.isArray(prev.rows) || prev.rows.length !== positions.length - 1) return null;
  const ok = prev.rows.every(
    (row, i) => row && row.ply === i + 1 && row.uci && normUci(row.uci) === normUci(positions[i + 1].uci)
  );
  return ok ? JSON.parse(JSON.stringify(prev.rows)) : null;
}

async function runStudy() {
  studySkipSaveId = "";
  const gen = ++studyPageGen;
  cancelStudy();
  const lineInput = document.getElementById("study-line");
  const colorInput = document.getElementById("study-color");
  const raw = lineInput ? lineInput.value : "";
  const color = colorInput && colorInput.value === "black" ? "black" : "white";
  studyState.line = raw;
  studyState.color = color;
  studyState.reportId = null;
  studyState.rows = [];
  studyState.common = null;
  studyState.focus = null;
  studyState.opening = null;
  studyState.exit = null;
  studyState.error = "";
  studyState.status = "running";
  const played = playStudyLine(raw);
  if (played.error) {
    studyState.status = "error";
    studyState.error = played.error;
    studyState.progress = "";
    renderStudy();
    return;
  }
  studyState.opening =
    typeof OpeningBook !== "undefined" && OpeningBook.detect ? OpeningBook.detect(played.sans) : null;
  const prev = loadStudyReports().find((item) => item.id === studyReportId(raw, color)) || null;
  const savedRows = reusableStudyRows(prev, played.positions);
  if (savedRows) {
    studyState.rows = savedRows;
    repairStudyPayload(studyState);
    const mine = savedRows.filter((row) => isUserStudyRow(row, color));
    const bad = mine.filter((row) => row.klass !== "ok");
    studyState.focus = bad.length
      ? { kind: "line", ply: bad[0].ply }
      : mine.length
        ? { kind: "line", ply: mine[0].ply }
        : null;
    studyState.progress = "Formação já analisada. Procurando partidas novas…";
    renderStudy();
    try {
      await runStudyGames(gen, played.positions, prev);
    } catch (err) {
      if (gen !== studyPageGen) return;
      console.error(err);
      studyState.status = "error";
      studyState.error = (err && err.message) || "A análise parou.";
      studyState.progress = "";
      renderStudy();
    }
    return;
  }
  studyState.progress = "Carregando o motor…";
  renderStudy();
  try {
    await bootEngine();
    if (gen !== studyPageGen) return;
    const infos = [];
    for (let i = 0; i < played.positions.length; i++) {
      if (gen !== studyPageGen) return;
      studyState.progress =
        "Linha: posição " + (i + 1) + " de " + played.positions.length + " · profundidade " + STUDY_DEPTH;
      paintStudyProgress();
      const info = await analyzeFenAt(played.positions[i].fen, STUDY_DEPTH, gen);
      if (gen !== studyPageGen || !info || info.discarded) return;
      infos[i] = info;
    }
    const rows = [];
    for (let ply = 1; ply < played.positions.length; ply++) {
      if (gen !== studyPageGen) return;
      let row = judgeStudyMove(
        played.positions[ply - 1],
        played.positions[ply],
        infos[ply - 1],
        infos[ply],
        STUDY_DEPTH,
        false,
        ply
      );
      const checked = await confirmStudyMove(played.positions[ply - 1], played.positions[ply], row, gen, ply);
      if (gen !== studyPageGen) return;
      if (!checked) return;
      rows.push(checked);
    }
    studyState.rows = rows;
    const bad = rows.filter((row) => isUserStudyRow(row, color) && row.klass !== "ok");
    const mine = rows.filter((row) => isUserStudyRow(row, color));
    studyState.focus = bad.length
      ? { kind: "line", ply: bad[0].ply }
      : mine.length
        ? { kind: "line", ply: mine[0].ply }
        : null;
    studyState.progress = "Formação pronta. Agora a continuação de cada partida, até a primeira imprecisão.";
    paintStudyProgress();
    renderStudyMain();
    await runStudyGames(gen, played.positions, prev);
  } catch (err) {
    if (gen !== studyPageGen) return;
    console.error(err);
    studyState.status = "error";
    studyState.error = (err && err.message) || "A análise parou.";
    studyState.progress = "";
    renderStudy();
  }
}

function stopStudy() {
  studyPageGen++;
  const has = !!(studyState.rows.length || studyGroups().length);
  studyState.status = has ? "done" : "idle";
  studyState.progress = has ? "Análise interrompida. O que já foi calculado continua aqui." : "";
  if (studyState.common && studyState.common.status === "running") {
    const groups = studyState.common.groups || [];
    if (groups.length < (studyState.common.scanned || 0)) studyState.common.partial = true;
    studyState.common.status = groups.length ? "done" : "empty";
  }
  renderStudy();
  if (has) saveStudySession();
}

async function runExitGames(gen, games) {
  const color = studyState.color;
  const named = !!(getMyName() || "").trim();
  const byId = new Map();
  getGames().forEach((game) => byId.set(game.id, game));
  const pool = [];
  const seen = new Set();
  (games || []).forEach((item) => {
    if (!item || !item.id || seen.has(item.id)) return;
    const game = byId.get(item.id);
    if (!game) return;
    seen.add(item.id);
    pool.push({ game, ply: Math.max(0, Number(item.ply) || 0) });
  });
  const prev = loadStudyReports().find((item) => item.id === studyState.reportId) || null;
  const known = new Map();
  let focusGameId = null;
  if (prev && prev.exit && prev.common && studyCommonFresh(prev.common) && prev.exit.san === (studyState.exit && studyState.exit.san)) {
    const prevGroups = prev.common.groups || [];
    prevGroups.forEach((group) => {
      if (group && group.gameId) known.set(group.gameId, group);
    });
    if (prev.focus && prev.focus.kind === "common" && prevGroups[prev.focus.index]) {
      focusGameId = prevGroups[prev.focus.index].gameId;
    }
  }
  studyState.common = {
    status: pool.length ? "running" : "empty",
    groups: [],
    scanned: pool.length,
    named,
  };
  renderStudyMain();
  if (!pool.length) {
    studyState.status = "done";
    studyState.progress = "";
    paintStudyProgress();
    syncStudyForm();
    renderStudy();
    return;
  }
  const fresh = pool.filter((item) => !known.has(item.game.id)).length;
  if (fresh && fresh < pool.length) {
    studyState.progress = pool.length - fresh + " partidas já estavam analisadas. Faltam " + fresh + ".";
    paintStudyProgress();
  }
  if (fresh) {
    if (!studyState.progress) studyState.progress = "Carregando o motor…";
    paintStudyProgress();
    await bootEngine();
  }
  if (gen !== studyPageGen) return;
  const found = [];
  for (let i = 0; i < pool.length; i++) {
    if (gen !== studyPageGen) return;
    const item = pool[i];
    let hit = known.get(item.game.id);
    if (hit) {
      hit = JSON.parse(JSON.stringify(hit));
    } else {
      hit = await firstErrorInGame(item.game, item.ply, color, gen);
      if (!hit || hit.aborted || gen !== studyPageGen) return;
      if (hit.skip) continue;
    }
    found.push(hit);
    studyState.common.groups = found.slice();
    if (focusGameId && hit.gameId === focusGameId) {
      studyState.focus = { kind: "common", index: found.length - 1 };
    } else if (hit.klass && hit.klass !== "ok" && !hit.clean && (!studyState.focus || studyState.focus.kind !== "common")) {
      studyState.focus = { kind: "common", index: found.length - 1 };
    }
    if (!known.has(item.game.id)) {
      renderStudyMain();
      saveStudySession();
    }
  }
  if (gen !== studyPageGen) return;
  studyState.common.groups = found;
  const errors = found.filter((item) => item.klass && item.klass !== "ok" && !item.clean);
  studyState.common.status = "done";
  studyState.status = "done";
  studyState.progress = fresh ? "" : "Nenhuma partida nova nessa saída. Relatório salvo reaproveitado.";
  if (errors.length && (!studyState.focus || studyState.focus.kind !== "common")) {
    studyState.focus = { kind: "common", index: found.indexOf(errors[0]) };
  } else if (!studyState.focus && found.length) {
    studyState.focus = { kind: "common", index: 0 };
  }
  paintStudyProgress();
  syncStudyForm();
  renderStudy();
  saveStudySession();
}

async function openExit(spec) {
  if (!spec || !spec.exitSan) return;
  studySkipSaveId = "";
  drill = null;
  const gen = ++studyPageGen;
  cancelStudy();
  const color = spec.color === "black" ? "black" : "white";
  const path = Array.isArray(spec.path) ? spec.path.filter(Boolean) : [];
  const exitSan = String(spec.exitSan);
  const book = Array.isArray(spec.bookSans) ? spec.bookSans.filter(Boolean) : [];
  const fen = spec.fen || "";
  const games = Array.isArray(spec.games) ? spec.games : [];
  studyFormReady = true;
  const lineEl = document.getElementById("study-line");
  const colorEl = document.getElementById("study-color");
  if (lineEl) lineEl.value = "";
  if (colorEl) colorEl.value = color;
  studyState = {
    line: formatStudySans(path.concat([exitSan])),
    color,
    reportId: exitReportId(color, fen, exitSan),
    status: games.length ? "running" : "done",
    progress: games.length ? "Carregando o motor…" : "",
    error: "",
    opening:
      typeof OpeningBook !== "undefined" && OpeningBook.detect ? OpeningBook.detect(path.concat([exitSan])) : null,
    rows: [],
    common: {
      status: games.length ? "running" : "empty",
      groups: [],
      scanned: games.length,
      named: !!(getMyName() || "").trim(),
    },
    focus: null,
    exit: {
      fen,
      san: exitSan,
      book,
      kind: spec.kind === "opp" ? "opp" : "me",
      path,
    },
  };
  renderStudy();
  try {
    await runExitGames(gen, games);
  } catch (err) {
    if (gen !== studyPageGen) return;
    console.error(err);
    studyState.status = "error";
    studyState.error = (err && err.message) || "A análise parou.";
    studyState.progress = "";
    renderStudy();
  }
}

let drill = null;

function drillItemsFrom(reports) {
  const seen = new Set();
  const items = [];
  reports.forEach((report) => {
    if (!report) return;
    const color = report.color === "black" ? "black" : "white";
    const mine = (report.rows || []).filter((row) => isUserStudyRow(row, color));
    const groups = (report.common && report.common.groups) || [];
    mine.concat(groups).forEach((row) => {
      if (!row || row.clean || !row.klass || row.klass === "ok" || !row.fenBefore || !row.bestUci) return;
      repairStudyRow(row);
      const key = fenPositionKey(row.fenBefore);
      if (seen.has(key)) return;
      seen.add(key);
      items.push({
        fen: row.fenBefore,
        bestUci: normUci(row.bestUci),
        best: row.best || uciToSan(row.fenBefore, row.bestUci),
        playedUci: normUci(row.uci),
        played: row.san || "",
        klass: row.klass,
        loss: row.loss,
        wmateAfter: row.wmateAfter,
        ply: row.ply,
        gameId: row.gameId || null,
        number: row.number || null,
        opponent: row.opponent || (color === "black" ? row.white : row.black) || "",
        line: report.line || "",
        result: null,
      });
    });
  });
  return items;
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function startDrill(scope) {
  const source = scope === "all" ? loadStudyReports() : [studyState];
  const items = drillItemsFrom(source);
  if (!items.length) {
    showToast("Ainda não há erros salvos para treinar.", true);
    return;
  }
  drill = { items: shuffle(items), index: 0, token: 0 };
  resetDrillItem();
  renderStudy();
  window.scrollTo(0, 0);
}

function stopDrill() {
  drill = null;
  renderStudy();
}

function resetDrillItem() {
  drill.token++;
  drill.sel = null;
  drill.status = "ask";
  drill.note = "";
  drill.tryMove = null;
  drill.fenAfter = null;
}

function stepDrill(dir) {
  if (!drill) return;
  const next = drill.index + dir;
  if (next < 0 || next >= drill.items.length) return;
  drill.index = next;
  resetDrillItem();
  renderDrill();
}

function drillItem() {
  return drill ? drill.items[drill.index] : null;
}

function markDrillResult(item, ok) {
  if (item.result == null) item.result = ok ? "first" : "miss";
}

function drillScoreText() {
  const done = drill.items.filter((item) => item.result != null);
  const first = done.filter((item) => item.result === "first").length;
  if (!done.length) return "Nenhum respondido ainda.";
  return "De primeira: " + first + " de " + done.length + " respondidos.";
}

function renderDrill() {
  const page = document.getElementById("study-page");
  const slot = document.getElementById("study-drill");
  if (!slot || !page) return;
  if (!drill) {
    page.classList.remove("drilling");
    slot.hidden = true;
    slot.innerHTML = "";
    return;
  }
  page.classList.add("drilling");
  slot.hidden = false;
  const item = drillItem();
  const turn = item.fen.split(" ")[1] === "b" ? "b" : "w";
  const side = turn === "b" ? "pretas" : "brancas";
  const moveNo = Math.ceil((Number(item.ply) || 0) / 2);
  const where = [
    item.number ? "Partida #" + item.number : "Formação " + item.line,
    item.opponent ? "vs " + item.opponent : "",
    moveNo ? "lance " + moveNo : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const solved = drill.status === "right" || drill.status === "good" || drill.status === "shown";
  const cardKind = drill.status === "right" || drill.status === "good" ? "k-right" : drill.status === "wrong" ? "k-wrong" : drill.status === "shown" ? "k-shown" : "";
  const feedbackKind = drill.status === "right" || drill.status === "good" ? "right" : drill.status === "wrong" ? "wrong" : "";
  const openBtn = item.gameId
    ? `<button type="button" data-open-game="${escapeHtml(item.gameId)}" data-open-ply="${Math.max(0, (Number(item.ply) || 1) - 1)}">Abrir partida #${escapeHtml(item.number || "—")}</button>`
    : "";
  slot.innerHTML = `
    <div class="study-layout">
      <div class="study-board-col">
        <div class="board-wrap drill-board${solved || drill.status === "checking" ? " locked" : ""}" id="drill-board"></div>
        <div class="controls">
          <button type="button" data-drill-act="prev" ${drill.index <= 0 ? "disabled" : ""}>Anterior</button>
          <span>${drill.index + 1} de ${drill.items.length}</span>
          <button type="button" data-drill-act="next" ${drill.index >= drill.items.length - 1 ? "disabled" : ""}>Próximo</button>
        </div>
      </div>
      <div>
        <article class="study-card drill-card ${cardKind}">
          <p class="study-kicker">${escapeHtml(where)}</p>
          <h3>Jogam as ${side}. Encontre o melhor lance.</h3>
          <p class="study-explain">Na partida, o lance daqui foi ${escapeHtml(studyKlassName(item.klass))}. Clique na peça e depois na casa.</p>
          <p class="drill-feedback ${feedbackKind}">${escapeHtml(drill.note || "")}</p>
          <div class="drill-actions">
            ${solved ? "" : `<button type="button" data-drill-act="show" ${drill.status === "checking" ? "disabled" : ""}>Mostrar resposta</button>`}
            ${solved && drill.index < drill.items.length - 1 ? `<button type="button" class="primary" data-drill-act="next">Próximo exercício</button>` : ""}
            ${solved ? `<button type="button" data-drill-act="retry">Ver de novo</button>` : ""}
            ${solved ? openBtn : ""}
            <button type="button" data-drill-act="exit">Sair do treino</button>
          </div>
        </article>
        <div class="study-summary" style="margin-top:0.7rem">
          <p class="drill-score">${escapeHtml(drillScoreText())}</p>
          <p class="study-muted">A resposta certa é o lance do motor. Outro lance também conta se, pelo motor, não perder chance de vitória a ponto de virar imprecisão.</p>
        </div>
      </div>
    </div>`;
  paintDrillBoard();
}

function paintDrillBoard() {
  const board = document.getElementById("drill-board");
  const item = drillItem();
  if (!board || !item) return;
  const orientation = item.fen.split(" ")[1] === "b" ? "black" : "white";
  const tried = drill.tryMove;
  if ((drill.status === "right" || drill.status === "good") && drill.fenAfter) {
    renderBoard(board, drill.fenAfter, null, orientation, { good: tried });
    return;
  }
  if (drill.status === "shown") {
    const best = squaresFromUci(item.bestUci);
    const played = squaresFromUci(item.playedUci);
    renderBoard(board, item.fen, null, orientation, { good: best, bad: played });
    return;
  }
  let dots = [];
  if (drill.sel) {
    try {
      dots = new Chess(item.fen).moves({ square: drill.sel, verbose: true }).map((m) => m.to);
    } catch (_) {}
  }
  const bad = drill.status === "wrong" && !drill.sel ? tried : null;
  renderBoard(board, item.fen, null, orientation, { sel: drill.sel, dots, bad });
}

function clickDrillSquare(sq) {
  const item = drillItem();
  if (!item || !["ask", "wrong"].includes(drill.status)) return;
  let chess;
  try {
    chess = new Chess(item.fen);
  } catch (_) {
    return;
  }
  if (drill.sel) {
    const legal = chess.moves({ square: drill.sel, verbose: true }).filter((m) => m.to === sq);
    if (legal.length) {
      const from = drill.sel;
      drill.sel = null;
      tryDrillMove(from, sq, legal);
      return;
    }
  }
  const piece = chess.get(sq);
  drill.sel = piece && piece.color === chess.turn() && drill.sel !== sq ? sq : null;
  paintDrillBoard();
}

async function tryDrillMove(from, to, legal) {
  const item = drillItem();
  const bestPromo = item.bestUci.slice(0, 4) === from + to ? item.bestUci[4] : null;
  const promo = legal.some((m) => m.promotion) ? bestPromo || "q" : undefined;
  const chess = new Chess(item.fen);
  const move = chess.move({ from, to, promotion: promo });
  if (!move) return;
  const uci = normUci(move.from + move.to + (move.promotion || ""));
  drill.tryMove = { from: move.from, to: move.to };
  drill.fenAfter = chess.fen();
  if (uci === item.bestUci) {
    markDrillResult(item, true);
    drill.status = "right";
    drill.note = "Certo! " + move.san + " é o lance do motor." + (item.played ? " Na partida saiu " + item.played + "." : "");
    renderDrill();
    return;
  }
  if (uci === item.playedUci) {
    markDrillResult(item, false);
    drill.status = "wrong";
    drill.note = move.san + " foi o lance da partida, o " + studyKlassName(item.klass) + ". Tente outro.";
    renderDrill();
    return;
  }
  const token = drill.token;
  drill.status = "checking";
  drill.note = "O motor está conferindo " + move.san + "…";
  renderDrill();
  const gen = studyPageGen;
  let row = null;
  try {
    await bootEngine();
    const before = await analyzeFenAt(item.fen, STUDY_DEPTH, gen);
    const after = before && !before.discarded ? await analyzeFenAt(drill.fenAfter, STUDY_DEPTH, gen) : null;
    if (after && !after.discarded) {
      row = judgeStudyMove(
        { fen: item.fen },
        { fen: drill.fenAfter, san: move.san, uci, from: move.from, to: move.to, color: move.color },
        before,
        after,
        STUDY_DEPTH,
        false,
        item.ply
      );
    }
  } catch (err) {
    console.error(err);
  }
  if (!drill || drill.token !== token) return;
  if (!row) {
    drill.status = "ask";
    drill.note = "Não consegui conferir esse lance com o motor. Tente de novo.";
    renderDrill();
    return;
  }
  if (row.klass === "ok") {
    markDrillResult(item, true);
    drill.status = "good";
    drill.note = "Também serve. " + move.san + " mantém a posição (" + formatEval(row.wcpAfter, row.wmateAfter) + "). O motor prefere " + item.best + ".";
  } else {
    markDrillResult(item, false);
    drill.status = "wrong";
    drill.note =
      move.san +
      " seria " +
      studyKlassName(row.klass) +
      ": a sua chance de vitória cai de " +
      Math.round(row.wpBefore) +
      "% para " +
      Math.round(row.wpAfter) +
      "%. Tente outro.";
  }
  renderDrill();
}

function showDrillAnswer() {
  const item = drillItem();
  if (!item) return;
  markDrillResult(item, false);
  drill.status = "shown";
  drill.sel = null;
  drill.note =
    "O motor joga " + item.best + "." + (item.played ? " Na partida saiu " + item.played + " (" + studyTagText(item) + ")." : "");
  renderDrill();
}



  function setOpen(next) {
    studyOpen = !!next;
    if (studyOpen) {
      cancelStudy();
      renderStudy();
    } else {
      studyPageGen++;
      if (studyState.status === "running") {
        studyState.status = studyState.rows.length || studyGroups().length ? "done" : "idle";
        studyState.progress = "";
      }
      if (drill && drill.status === "checking") resetDrillItem();
    }
  }

  function presetForm(line, color) {
    const lineEl = document.getElementById("study-line");
    const colorEl = document.getElementById("study-color");
    if (lineEl && !studyRunning()) lineEl.value = line;
    if (colorEl && !studyRunning()) colorEl.value = color;
    const go = document.getElementById("study-go");
    if (go) go.focus();
  }

  function handleKey(e) {
    if (drill) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepDrill(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepDrill(1);
      } else if (e.key === "Escape") {
        stopDrill();
      }
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepStudy(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepStudy(1);
    }
  }

const studyForm = document.getElementById("study-form");
if (studyForm) {
  studyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runStudy();
  });
}
const studyStop = document.getElementById("study-stop");
if (studyStop) studyStop.addEventListener("click", stopStudy);
document.getElementById("study-page").addEventListener("click", (event) => {
  const drillStartBtn = event.target.closest("[data-drill]");
  if (drillStartBtn) {
    startDrill(drillStartBtn.dataset.drill);
    return;
  }
  const drillSq = event.target.closest("#drill-board [data-sq]");
  if (drillSq) {
    clickDrillSquare(drillSq.dataset.sq);
    return;
  }
  const drillAct = event.target.closest("[data-drill-act]");
  if (drillAct && drill) {
    const act = drillAct.dataset.drillAct;
    if (act === "next") stepDrill(1);
    else if (act === "prev") stepDrill(-1);
    else if (act === "show") showDrillAnswer();
    else if (act === "exit") stopDrill();
    else if (act === "retry") {
      resetDrillItem();
      renderDrill();
    }
    return;
  }
  const openReportBtn = event.target.closest("[data-study-open]");
  if (openReportBtn) {
    openStudyReport(Number(openReportBtn.dataset.studyOpen));
    return;
  }
  const deleteReportBtn = event.target.closest("[data-study-delete]");
  if (deleteReportBtn) {
    deleteStudyReport(Number(deleteReportBtn.dataset.studyDelete));
    return;
  }
  const gameBtn = event.target.closest("[data-open-game]");
  if (gameBtn) {
    openStudyGame(gameBtn.dataset.openGame, Number(gameBtn.dataset.openPly) || 0);
    return;
  }
  const plyBtn = event.target.closest("[data-study-ply]");
  if (plyBtn) {
    studyState.focus = { kind: "line", ply: Number(plyBtn.dataset.studyPly) };
    renderStudyMain();
    saveStudySession();
    return;
  }
  const commonBtn = event.target.closest("[data-study-common]");
  if (commonBtn) {
    studyState.focus = { kind: "common", index: Number(commonBtn.dataset.studyCommon) };
    renderStudyMain();
    renderStudyCommon();
    saveStudySession();
    return;
  }
  if (event.target.closest("#study-prev")) stepStudy(-1);
  if (event.target.closest("#study-next")) stepStudy(1);
});

  loadStudySession();

  return {
    isOpen: () => studyOpen,
    setOpen,
    render: renderStudy,
    presetForm,
    openExit,
    handleKey,
  };
}

#!/usr/bin/env python3
"""One-shot extraction of screen modules from js/app.js. Deleted after it runs."""
from pathlib import Path

root = Path("/Users/fredericodrumond/Documents/Projetos/easy_chess")
src_path = root / "js" / "app.js"
lines = src_path.read_text(encoding="utf-8").splitlines(keepends=True)


def sl(a, b):
    """1-indexed inclusive slice."""
    return "".join(lines[a - 1 : b])


def must_replace(text, old, new, label):
    if old not in text:
        raise SystemExit(f"MISSING snippet ({label}):\n{old[:240]}")
    return text.replace(old, new, 1)


def ident_char(ch):
    return ch.isalnum() or ch in "_$-"


def replace_word(text, name, repl):
    out = []
    i = 0
    n = len(text)
    count = 0
    while i < n:
        ch = text[i]
        if ident_char(ch) and text.startswith(name, i):
            before_ok = i == 0 or not ident_char(text[i - 1])
            after = i + len(name)
            after_ok = after >= n or not ident_char(text[after])
            if before_ok and after_ok:
                out.append(repl)
                i = after
                count += 1
                continue
        out.append(ch)
        i += 1
    return "".join(out), count


# --- stats ---
stats_body = sl(1792, 2512)
stats_body = must_replace(
    stats_body,
    "const mine = games.filter((game) => myColor(game));",
    "const mine = getGames().filter((game) => myColor(game));",
    "stats games",
)
stats_body = must_replace(
    stats_body,
    'const who = escapeHtml((myName || "").trim() || "você");',
    'const who = escapeHtml((getMyName() || "").trim() || "você");',
    "stats myName",
)
stats_clicks = sl(5180, 5205)
if not stats_clicks.lstrip().startswith('document.getElementById("stats-page")'):
    raise SystemExit("stats click slice drifted")

stats_js = f"""import {{ escapeHtml }} from "./util.js";
import {{ parseHeaders, playedAtFromParts, momentEnd }} from "./pgn.js";

export function createStatsPage(deps) {{
  const {{ getGames, getMyName, myColor, outcomeForMe, button }} = deps;
  let statsOpen = false;
{sl(1778, 1790)}
{stats_body}
  function paintBtn() {{
    if (!button) return;
    button.textContent = statsOpen ? "Partidas" : "Estatísticas";
    button.classList.toggle("active-mode", statsOpen);
    button.setAttribute("aria-pressed", statsOpen ? "true" : "false");
  }}

  function setOpen(next) {{
    statsOpen = !!next;
    document.body.classList.toggle("show-stats", statsOpen);
    paintBtn();
    if (statsOpen) renderStats();
  }}

{stats_clicks}
  return {{
    isOpen: () => statsOpen,
    setOpen,
    render: renderStats,
  }};
}}
"""

# --- cards ---
cards_body = sl(3471, 3778)
cards_body = must_replace(
    cards_body,
    """function setCardsOpen(open) {
  cardsOpen = open;
  if (open) {
    if (studyOpen) setStudyOpen(false);
    if (statsOpen) setStatsOpen(false);
    if (explorerOpen) setExplorerOpen(false);
  }
  document.body.classList.toggle("show-cards", open);
  paintCardsBtn();
  if (open) renderCards();
}""",
    """function setCardsOpen(open) {
  cardsOpen = open;
  document.body.classList.toggle("show-cards", open);
  paintCardsBtn();
  if (open) renderCards();
}""",
    "setCardsOpen",
)
cards_body = must_replace(
    cards_body,
    """  if (action === "filter") {
    setCardsOpen(false);
    els.filterMoves.value = card.filterLine;
    els.filterColor.value = card.color === "black" ? "black" : "white";
    readFiltersFromUi();
    showToast(`Partidas filtradas: ${card.title}.`);
  } else if (action === "study") {
    setStudyOpen(true);
    const line = document.getElementById("study-line");
    const color = document.getElementById("study-color");
    if (line && !studyRunning()) line.value = card.studyLine;
    if (color && !studyRunning()) color.value = card.color === "black" ? "black" : "white";
    const go = document.getElementById("study-go");
    if (go) go.focus();
  } else if (action === "reset-check") {""",
    """  if (action === "filter") {
    setCardsOpen(false);
    onFilter(card);
  } else if (action === "study") {
    onStudy(card);
  } else if (action === "reset-check") {""",
    "runCardAction",
)
cards_clicks = sl(5061, 5111)
if not cards_clicks.lstrip().startswith('document.getElementById("cards-page")'):
    raise SystemExit("cards click slice drifted")

cards_js = f"""import {{ escapeHtml }} from "./util.js";
import {{ renderBoard }} from "./board.js";

export function createCardsPage(deps) {{
  const {{ onFilter, onStudy }} = deps;
{cards_body}

  function handleKey(e) {{
    if (e.key === "ArrowLeft") {{
      e.preventDefault();
      stepCard(-1);
    }} else if (e.key === "ArrowRight") {{
      e.preventDefault();
      stepCard(1);
    }} else if (e.key === "Home") {{
      e.preventDefault();
      setCardPly(0);
    }} else if (e.key === "End") {{
      e.preventDefault();
      setCardPly(Infinity);
    }}
  }}

{cards_clicks}
  return {{
    isOpen: () => cardsOpen,
    setOpen: setCardsOpen,
    handleKey,
  }};
}}
"""

# --- explorer ---
explorer_body = sl(4383, 4901)
explorer_body = must_replace(
    explorer_body,
    """function paintExplorerBtn() {
  const btn = els.explorerBtn;
  if (!btn) return;
  btn.textContent = explorerOpen ? "Partidas" : "Explorador";
  btn.classList.toggle("active-mode", explorerOpen);
  btn.setAttribute("aria-pressed", explorerOpen ? "true" : "false");
}""",
    """function paintExplorerBtn() {
  if (!button) return;
  button.textContent = explorerOpen ? "Partidas" : "Explorador";
  button.classList.toggle("active-mode", explorerOpen);
  button.setAttribute("aria-pressed", explorerOpen ? "true" : "false");
}""",
    "paintExplorerBtn",
)
explorer_body = must_replace(
    explorer_body,
    """function setExplorerOpen(open) {
  explorerOpen = open;
  if (open) {
    if (studyOpen) setStudyOpen(false);
    if (statsOpen) setStatsOpen(false);
    if (cardsOpen) setCardsOpen(false);
    if (!explorerChess) resetExplorerLine();
    document.body.classList.add("show-explorer");
    ensureExplorerIndex();
    window.scrollTo(0, 0);
  } else {
    document.body.classList.remove("show-explorer");
  }
  paintExplorerBtn();
  if (open) renderExplorer();
}""",
    """function setExplorerOpen(open) {
  explorerOpen = open;
  if (open) {
    if (!explorerChess) resetExplorerLine();
    document.body.classList.add("show-explorer");
    ensureExplorerIndex();
    window.scrollTo(0, 0);
  } else {
    document.body.classList.remove("show-explorer");
  }
  paintExplorerBtn();
  if (open) renderExplorer();
}""",
    "setExplorerOpen",
)
explorer_body, n_games = replace_word(explorer_body, "games", "getGames()")
explorer_body, n_name = replace_word(explorer_body, "myName", "getMyName()")
if n_games != 4 or n_name != 2:
    raise SystemExit(f"explorer ident counts games={n_games} myName={n_name}")

explorer_clicks = sl(5013, 5059)
if not explorer_clicks.lstrip().startswith('document.getElementById("explorer-page")'):
    raise SystemExit("explorer click slice drifted")
explorer_clicks = must_replace(
    explorer_clicks,
    """    setExplorerOpen(false);
    selectGame(id);
    goToPly(ply);
    window.scrollTo(0, 0);""",
    """    onOpenGame(id, ply);""",
    "explorer open game",
)

explorer_state = """let explorerOpen = false;
let explorerColor = "white";
let explorerChess = null;
let explorerStack = [];
let explorerSel = null;
let explorerIndex = null;
let explorerIndexColor = null;
let explorerMineTotal = 0;
let explorerIndexGen = 0;
let explorerBuilding = false;
let explorerBuildCursor = 0;
let explorerBuildTotal = 0;
let explorerRefShown = 30;
let explorerRefKey = "";

function parseElo(value) {
  const n = Number(String(value || "").trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
"""

explorer_js = f"""import {{ escapeHtml, formatDate }} from "./util.js";
import {{ getChess }} from "./chess.js";
import {{ renderBoard }} from "./board.js";

export function createExplorerPage(deps) {{
  const {{ getGames, getMyName, myColor, getGameSans, button, onOpenGame }} = deps;
  {explorer_state}
{explorer_body}

  function handleKey(e) {{
    if (e.key === "ArrowLeft") {{
      e.preventDefault();
      explorerJump(explorerStack.length - 2);
    }} else if (e.key === "ArrowRight") {{
      e.preventDefault();
      explorerForward();
    }} else if (e.key === "Home") {{
      e.preventDefault();
      explorerJump(0);
    }}
  }}

{explorer_clicks}
  return {{
    isOpen: () => explorerOpen,
    setOpen: setExplorerOpen,
    render: renderExplorer,
    invalidate: invalidateExplorerIndex,
    resetLine: resetExplorerLine,
    handleKey,
  }};
}}
"""

# --- compare ---
compare_body = sl(672, 700) + "\n" + sl(1441, 1761)
compare_body = must_replace(
    compare_body,
    "  // compareMoveCount = lances completos; 0 / \"todos\" => partida inteira\n",
    "  // limite de lances completos; 0 / \"todos\" => partida inteira\n",
    "compare comment",
)
compare_body = must_replace(
    compare_body,
    """function selectedCompareGames() {
  return games.filter((g) => compareIds.has(g.id));
}""",
    """function selectedCompareGames() {
  return selectedGames();
}""",
    "selectedCompareGames",
)
compare_body = must_replace(
    compare_body,
    """  if (selected.length < 2) {
    mode = "view";
    renderAll();
    showToast("Selecione pelo menos 2 partidas para comparar.", true);
    return;
  }""",
    """  if (selected.length < 2) {
    exitCompare();
    return;
  }""",
    "exitCompare",
)
compare_body = must_replace(
    compare_body,
    "compareMoveCount = !n || n < 0 ? 0 : Math.max(1, Math.min(80, Math.floor(n)));",
    "setMoveCount(!n || n < 0 ? 0 : Math.max(1, Math.min(80, Math.floor(n))));",
    "setMoveCount",
)
compare_body = must_replace(
    compare_body,
    "compareLockstep = e.target.checked;",
    "setLockstep(e.target.checked);",
    "setLockstep",
)
compare_body = must_replace(
    compare_body,
    "activePattern = btn.dataset.pat;",
    "setActivePattern(btn.dataset.pat);",
    "setActivePattern",
)
compare_body = compare_body.replace("els.workspace", "workspace")
compare_body, n_move = replace_word(compare_body, "compareMoveCount", "getMoveCount()")
compare_body, n_lock = replace_word(compare_body, "compareLockstep", "getLockstep()")
compare_body, n_pat = replace_word(compare_body, "activePattern", "getActivePattern()")
if n_move < 5 or n_lock < 2 or n_pat < 2:
    raise SystemExit(f"compare idents move={n_move} lock={n_lock} pat={n_pat}")

compare_js = f"""import {{ escapeHtml, formatDate }} from "./util.js";
import {{ getChess }} from "./chess.js";
import {{ buildPositions }} from "./game.js";
import {{ renderBoard }} from "./board.js";

export function createCompare(deps) {{
  const {{
    selectedGames,
    getMoveCount,
    setMoveCount,
    getLockstep,
    setLockstep,
    outcomeForMe,
    myOrientation,
    hintAttr,
    patternButtonsHtml,
    setPattern,
    getActivePattern,
    setActivePattern,
    persist,
    cancelStudy,
    findGame,
    workspace,
    exitCompare,
  }} = deps;
  let comparePly = {{}};

{compare_body}

  function resetPly() {{
    comparePly = {{}};
  }}

  function handleKey(e) {{
    if (e.key === "ArrowLeft") {{
      e.preventDefault();
      stepCompareAll(-1);
    }} else if (e.key === "ArrowRight") {{
      e.preventDefault();
      stepCompareAll(1);
    }} else if (e.key === "Home") {{
      e.preventDefault();
      setComparePlyAll(0);
      renderCompare();
    }} else if (e.key === "End") {{
      e.preventDefault();
      selectedCompareGames().forEach((g) => {{
        const pos = buildPositions(g.pgn);
        comparePly[g.id] = maxPlyForCompareLimit(pos.length);
      }});
      renderCompare();
    }}
  }}

  return {{ render: renderCompare, resetPly, handleKey }};
}}
"""

# --- study ---
study_body = sl(2514, 2888) + "\n" + sl(2904, 3428) + "\n" + sl(3780, 4380)
study_body = must_replace(
    study_body,
    """function openStudyGame(id, ply) {
  setStudyOpen(false);
  selectGame(id);
  goToPly(ply);
}""",
    """function openStudyGame(id, ply) {
  onOpenGame(id, ply);
}""",
    "openStudyGame",
)
study_body = must_replace(
    study_body,
    "else if (els.filterMoves && els.filterMoves.value.trim()) line.value = els.filterMoves.value.trim();",
    "else if (getFilterLine()) line.value = getFilterLine();",
    "getFilterLine",
)
study_body, n_engine = replace_word(study_body, "engineClient", "getEngine()")
study_body, n_sgames = replace_word(study_body, "games", "getGames()")
study_body, n_sname = replace_word(study_body, "myName", "getMyName()")
if n_engine != 1 or n_sgames != 2 or n_sname != 1:
    raise SystemExit(f"study idents engine={n_engine} games={n_sgames} myName={n_sname}")

study_clicks = sl(5113, 5178)
if not study_clicks.lstrip().startswith("const studyForm"):
    raise SystemExit("study click slice drifted:\n" + study_clicks[:80])

study_js = f"""import {{ escapeHtml }} from "./util.js";
import {{ getChess }} from "./chess.js";
import {{ renderBoard }} from "./board.js";
import {{ normUci, toWhite, whiteShare, uciToSan, terminalResult, formatEval }} from "./eval.js";

export function createStudyPage(deps) {{
  const {{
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
    button,
  }} = deps;

{study_body}

  function paintBtn() {{
    if (!button) return;
    button.textContent = studyOpen ? "Partidas" : "Estudo";
    button.classList.toggle("active-mode", studyOpen);
    button.setAttribute("aria-pressed", studyOpen ? "true" : "false");
  }}

  function setOpen(next) {{
    studyOpen = !!next;
    document.body.classList.toggle("show-study", studyOpen);
    if (studyOpen) {{
      cancelStudy();
      renderStudy();
    }} else {{
      studyPageGen++;
      if (studyState.status === "running") {{
        studyState.status = studyState.rows.length ? "done" : "idle";
        studyState.progress = "";
      }}
      if (drill && drill.status === "checking") resetDrillItem();
    }}
    paintBtn();
  }}

  function dismiss() {{
    studyOpen = false;
    studyPageGen++;
    document.body.classList.remove("show-study");
    if (studyState.status === "running") {{
      studyState.status = studyState.rows.length ? "done" : "idle";
      studyState.progress = "";
    }}
    paintBtn();
  }}

  function presetForm(line, color) {{
    const lineEl = document.getElementById("study-line");
    const colorEl = document.getElementById("study-color");
    if (lineEl && !studyRunning()) lineEl.value = line;
    if (colorEl && !studyRunning()) colorEl.value = color;
    const go = document.getElementById("study-go");
    if (go) go.focus();
  }}

  function handleKey(e) {{
    if (drill) {{
      if (e.key === "ArrowLeft") {{
        e.preventDefault();
        stepDrill(-1);
      }} else if (e.key === "ArrowRight") {{
        e.preventDefault();
        stepDrill(1);
      }} else if (e.key === "Escape") {{
        stopDrill();
      }}
      return;
    }}
    if (e.key === "ArrowLeft") {{
      e.preventDefault();
      stepStudy(-1);
    }} else if (e.key === "ArrowRight") {{
      e.preventDefault();
      stepStudy(1);
    }}
  }}

{study_clicks}
  loadStudySession();

  return {{
    isOpen: () => studyOpen,
    setOpen,
    dismiss,
    render: renderStudy,
    presetForm,
    handleKey,
  }};
}}
"""

# --- app.js ---
kept = (
    sl(1, 670)
    + sl(703, 970)
    + sl(1008, 1012)
    + "\n"
    + sl(1060, 1440)
    + sl(4903, 5007)
    + sl(5207, len(lines))
)

wiring = r'''
const statsPage = createStatsPage({
  getGames: () => games,
  getMyName: () => myName,
  myColor,
  outcomeForMe,
  button: els.statsBtn,
});

const cardsPage = createCardsPage({
  onFilter(card) {
    els.filterMoves.value = card.filterLine;
    els.filterColor.value = card.color === "black" ? "black" : "white";
    readFiltersFromUi();
    showToast(`Partidas filtradas: ${card.title}.`);
  },
  onStudy(card) {
    setStudyOpen(true);
    studyPage.presetForm(card.studyLine, card.color === "black" ? "black" : "white");
  },
});

const explorerPage = createExplorerPage({
  getGames: () => games,
  getMyName: () => myName,
  myColor,
  getGameSans,
  button: els.explorerBtn,
  onOpenGame(id, ply) {
    setExplorerOpen(false);
    selectGame(id);
    goToPly(ply);
    window.scrollTo(0, 0);
  },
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
  patternButtonsHtml,
  setPattern,
  getActivePattern: () => activePattern,
  setActivePattern: (id) => {
    activePattern = id;
  },
  persist,
  cancelStudy,
  findGame,
  workspace: els.workspace,
  exitCompare() {
    mode = "view";
    renderAll();
    showToast("Selecione pelo menos 2 partidas para comparar.", true);
  },
});

const studyPage = createStudyPage({
  getGames: () => games,
  getMyName: () => myName,
  myColor,
  outcomeForMe,
  getGameSans,
  parseMovePattern,
  normalizeSan,
  cancelStudy,
  bootEngine,
  getEngine: () => engineClient,
  showToast,
  onOpenGame(id, ply) {
    setStudyOpen(false);
    selectGame(id);
    goToPly(ply);
  },
  getFilterLine: () => (els.filterMoves && els.filterMoves.value.trim()) || "",
  button: els.studyBtn,
});

function setStatsOpen(open) {
  if (open && studyPage.isOpen()) studyPage.dismiss();
  if (open && cardsPage.isOpen()) cardsPage.setOpen(false);
  if (open && explorerPage.isOpen()) explorerPage.setOpen(false);
  statsPage.setOpen(open);
}

function setStudyOpen(open) {
  if (open) {
    if (cardsPage.isOpen()) cardsPage.setOpen(false);
    if (explorerPage.isOpen()) explorerPage.setOpen(false);
    statsPage.setOpen(false);
  }
  studyPage.setOpen(open);
}

function setCardsOpen(open) {
  if (open) {
    if (studyPage.isOpen()) studyPage.setOpen(false);
    if (statsPage.isOpen()) statsPage.setOpen(false);
    if (explorerPage.isOpen()) explorerPage.setOpen(false);
  }
  cardsPage.setOpen(open);
}

function setExplorerOpen(open) {
  if (open) {
    if (studyPage.isOpen()) studyPage.setOpen(false);
    if (statsPage.isOpen()) statsPage.setOpen(false);
    if (cardsPage.isOpen()) cardsPage.setOpen(false);
  }
  explorerPage.setOpen(open);
}

els.statsBtn.addEventListener("click", () => setStatsOpen(!statsPage.isOpen()));
if (els.studyBtn) els.studyBtn.addEventListener("click", () => setStudyOpen(!studyPage.isOpen()));
document.getElementById("btn-cards").addEventListener("click", () => setCardsOpen(!cardsPage.isOpen()));
if (els.explorerBtn) els.explorerBtn.addEventListener("click", () => setExplorerOpen(!explorerPage.isOpen()));

'''

marker = "function renderAll() {"
if kept.count(marker) != 1:
    raise SystemExit(f"renderAll count {kept.count(marker)}")
kept = kept.replace(marker, wiring + marker, 1)
kept = must_replace(
    kept,
    """function renderAll() {
  renderList();
  if (mode === "compare") renderCompare();
  else renderViewer();
  if (statsOpen) renderStats();
  if (explorerOpen) renderExplorer();
}""",
    """function renderAll() {
  renderList();
  if (mode === "compare") comparePage.render();
  else renderViewer();
  if (statsPage.isOpen()) statsPage.render();
  if (explorerPage.isOpen()) explorerPage.render();
}""",
    "renderAll",
)
kept = must_replace(
    kept,
    'import { createFeedback } from "./ui.js";\n',
    """import { createFeedback } from "./ui.js";
import { normUci, toWhite, whiteShare, uciToSan, terminalResult, formatEval } from "./eval.js";
import { createStatsPage } from "./stats.js";
import { createCardsPage } from "./cards.js";
import { createExplorerPage } from "./explorer.js";
import { createCompare } from "./compare.js";
import { createStudyPage } from "./study.js";
""",
    "imports",
)
kept = must_replace(
    kept,
    "let comparePly = {}; // gameId -> ply\n",
    "",
    "comparePly decl",
)
kept = kept.replace("invalidateExplorerIndex();", "explorerPage.invalidate();")
kept = kept.replace("resetExplorerLine();", "explorerPage.resetLine();")
kept = kept.replace("comparePly = {};", "comparePage.resetPly();")
kept = kept.replace("renderCompare();", "comparePage.render();")

# sanity
for bad, label in [
    ("function renderCompare", "app still has renderCompare"),
    ("function renderStats", "app still has renderStats"),
    ("function renderCards", "app still has renderCards"),
    ("function renderExplorer", "app still has renderExplorer"),
    ("function renderStudy", "app still has renderStudy"),
    ("let comparePly", "comparePly left in app"),
    ("function normUci", "normUci left in app"),
    ("function terminalResult", "terminalResult left in app"),
    ("function formatEval", "formatEval left in app"),
]:
    if bad in kept:
        raise SystemExit(label)

for name, text, bads in [
    ("stats", stats_js, ["els.", "studyOpen", "cardsOpen"]),
    ("cards", cards_js, ["els.", "setStudyOpen", "readFiltersFromUi", "studyRunning", "studyOpen"]),
    ("explorer", explorer_js, ["selectGame", "els.", "setStudyOpen", "myName", " of games", "games.filter", "games.length", "!games"]),
    ("compare", compare_js, ["els.", "renderAll(", "showToast", "mode =", "compareMoveCount", "compareLockstep", "activePattern"]),
    ("study", study_js, ["selectGame", "goToPly", "els.", "engineClient", "setStudyOpen"]),
]:
    for bad in bads:
        if bad in text:
            raise SystemExit(f"{name} still contains {bad!r}")

(root / "js" / "stats.js").write_text(stats_js, encoding="utf-8")
(root / "js" / "cards.js").write_text(cards_js, encoding="utf-8")
(root / "js" / "explorer.js").write_text(explorer_js, encoding="utf-8")
(root / "js" / "compare.js").write_text(compare_js, encoding="utf-8")
(root / "js" / "study.js").write_text(study_js, encoding="utf-8")
src_path.write_text(kept, encoding="utf-8")

print("app", kept.count("\n") + 1)
print("stats", stats_js.count("\n") + 1)
print("cards", cards_js.count("\n") + 1)
print("explorer", explorer_js.count("\n") + 1)
print("compare", compare_js.count("\n") + 1)
print("study", study_js.count("\n") + 1)

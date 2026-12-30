import { escapeHtml, formatDate } from "./util.js?v=20261128";
import { playedAtFromParts } from "./pgn.js?v=20261219";
import { gamesGateHtml } from "./account-session.js?v=20261230f";

const SHORTCUTS = [
  { page: "games", title: "Partidas", text: "Revise lance a lance e analise com o motor quando quiser." },
  { page: "stats", title: "Estatísticas", text: "Rating, resultados e desempenho por abertura." },
  { page: "explorer", title: "Explorador", text: "O que você mais jogou em cada posição." },
  { page: "study", title: "Estudos", text: "Linhas de repertório. Exige conta conectada." },
  { page: "about", title: "Como funciona", text: "Para que serve o app." },
];

function formatLastChessComSyncAt(iso) {
  if (typeof iso !== "string") return "Ainda não sincronizou com o Chess.com";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "Ainda não sincronizou com o Chess.com";
  const day = date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time}`.replace(/,/g, "");
}

export function createHomePage(deps) {
  const { getGames, getGamesViewState, getMyName, getLastChessComSyncAt, myColor, outcomeForMe, onOpenGame, navigate, onSync, onRetryGames } = deps;
  const root = document.getElementById("home-root");

  function syncStampHtml() {
    return `<p class="sync-stamp">${escapeHtml(formatLastChessComSyncAt(getLastChessComSyncAt()))}</p>`;
  }

  function playedAt(game) {
    const t = playedAtFromParts(game.date || "", game.endTime || "");
    if (t != null) return t;
    const imported = Date.parse(game.importedAt || "");
    return Number.isFinite(imported) ? imported : 0;
  }

  function myElo(game) {
    const color = myColor(game);
    const raw = color === "white" ? game.whiteElo : color === "black" ? game.blackElo : "";
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function emptyHtml() {
    const name = getMyName();
    const nickLine = name
      ? ""
      : `<p>Primeiro, informe o seu nick em <a href="#/dados">Dados</a> — o nome como aparece no PGN.</p>`;
    return `
      <div class="home-empty">
        <h2>Comece importando suas partidas</h2>
        ${nickLine}
        <p>Sincronize o seu usuário do Chess.com ou arraste um arquivo PGN.</p>
        <div class="home-empty-actions">
          <button type="button" class="primary" data-sync="1">Sincronizar Chess.com</button>
          <label class="btn" for="file-input">Importar PGN</label>
        </div>
      </div>`;
  }

  function render() {
    const games = getGames();
    const name = getMyName();
    const greeting = name ? `Olá, ${escapeHtml(name)}` : "Olá";
    const status = typeof getGamesViewState === "function" ? getGamesViewState() : "ready";
    if (status !== "ready") {
      root.innerHTML = `<h1 class="page-title">${greeting}</h1>${syncStampHtml()}${gamesGateHtml(status, escapeHtml)}`;
      return;
    }
    if (!games.length) {
      root.innerHTML = `<h1 class="page-title">${greeting}</h1>${syncStampHtml()}${emptyHtml()}`;
      return;
    }

    const sorted = [...games].sort((a, b) => playedAt(b) - playedAt(a));
    const tally = { win: 0, draw: 0, loss: 0 };
    games.forEach((g) => {
      const kind = outcomeForMe(g).kind;
      if (kind in tally) tally[kind]++;
    });
    const decided = tally.win + tally.draw + tally.loss;
    const pct = (n) => (decided ? Math.round((n / decided) * 100) : 0);
    const rated = sorted.find((g) => myElo(g) != null);
    const elo = rated ? myElo(rated) : null;
    const last = sorted[0];

    const recent = sorted
      .slice(0, 6)
      .map((g) => {
        const out = outcomeForMe(g);
        const opening = g.eco || g.opening ? `${g.eco ? g.eco + " · " : ""}${g.opening || ""}` : "";
        return `
          <button type="button" class="home-game" data-open-game="${g.id}">
            <span class="badge ${out.kind}">${escapeHtml(out.label)}</span>
            <span class="home-game-main">
              <strong>${escapeHtml(g.white)} vs ${escapeHtml(g.black)}</strong>
              <small>${escapeHtml(opening || "Abertura não identificada")}</small>
            </span>
            <span class="home-game-date">${escapeHtml(formatDate(g.date))}</span>
          </button>`;
      })
      .join("");

    const shortcuts = SHORTCUTS.map(
      (s) => `
        <a class="home-link" href="#" data-go="${s.page}">
          <strong>${s.title}</strong>
          <span>${s.text}</span>
        </a>`
    ).join("");

    root.innerHTML = `
      <h1 class="page-title">${greeting}</h1>
      ${syncStampHtml()}

      <div class="home-stats">
        <div class="panel home-stat">
          <span class="home-stat-label">Partidas</span>
          <strong>${games.length}</strong>
          <small>Última em ${escapeHtml(formatDate(last.date))}</small>
        </div>
        <div class="panel home-stat">
          <span class="home-stat-label">Rating atual</span>
          <strong>${elo ?? "—"}</strong>
          <small>${elo ? "da partida mais recente" : "sem Elo no PGN"}</small>
        </div>
        <div class="panel home-stat home-record">
          <span class="home-stat-label">Resultados</span>
          <div class="home-record-nums">
            <span><b class="w">${tally.win}</b> vitórias</span>
            <span><b class="d">${tally.draw}</b> empates</span>
            <span><b class="l">${tally.loss}</b> derrotas</span>
          </div>
          <div class="ex-bar big" title="${pct(tally.win)}% · ${pct(tally.draw)}% · ${pct(tally.loss)}%">
            <i class="win" style="width:${pct(tally.win)}%"></i>
            <i class="draw" style="width:${pct(tally.draw)}%"></i>
            <i class="loss" style="width:${pct(tally.loss)}%"></i>
          </div>
        </div>
      </div>

      <div class="home-cols">
        <div>
          <div class="panel-label-row">
            <h2 class="panel-label">Partidas recentes</h2>
            <a href="#" data-go="games">Ver todas</a>
          </div>
          <div class="panel home-games">${recent}</div>
        </div>
        <div>
          <h2 class="panel-label">Ir para</h2>
          <div class="home-links">${shortcuts}</div>
        </div>
      </div>`;
  }

  root.addEventListener("click", (event) => {
    const retry = event.target.closest("[data-retry-games]");
    if (retry) {
      event.preventDefault();
      if (typeof onRetryGames === "function") onRetryGames();
      return;
    }
    const sync = event.target.closest("[data-sync]");
    if (sync) {
      event.preventDefault();
      if (typeof onSync === "function") onSync();
      return;
    }
    const open = event.target.closest("[data-open-game]");
    if (open) {
      onOpenGame(open.dataset.openGame);
      return;
    }
    const go = event.target.closest("[data-go]");
    if (go) {
      event.preventDefault();
      navigate(go.dataset.go);
    }
  });

  return { render };
}

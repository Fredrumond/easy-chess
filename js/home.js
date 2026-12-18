import { escapeHtml, formatDate } from "./util.js?v=20261128";
import { playedAtFromParts } from "./pgn.js?v=20261128";

const SHORTCUTS = [
  { page: "games", title: "Partidas", text: "Revise lance a lance com o motor e marque padrões." },
  { page: "stats", title: "Estatísticas", text: "Rating, resultados e desempenho por abertura." },
  { page: "explorer", title: "Explorador", text: "O que você mais jogou em cada posição." },
  { page: "study", title: "Estudo", text: "Ache onde você erra numa formação e treine." },
  { page: "cards", title: "Fichas", text: "Planos e armadilhas das suas aberturas." },
  { page: "about", title: "Como funciona", text: "Para que serve o app e o ciclo de estudo." },
];

function joinOu(list) {
  const items = [...new Set((list || []).filter(Boolean))];
  if (!items.length) return "a linha";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ou ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ou ${items[items.length - 1]}`;
}

export function createHomePage(deps) {
  const { getGames, getMyName, myColor, outcomeForMe, onOpenGame, navigate, getHoles, onOpenExit, onTrain, onOpenCard, onSync } = deps;
  const root = document.getElementById("home-root");
  let holeActions = [];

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
    return `
      <div class="home-empty">
        <h2>Comece importando suas partidas</h2>
        <p>Sincronize o seu usuário do Chess.com ou arraste um arquivo PGN.</p>
        <div class="home-empty-actions">
          <button type="button" class="primary" data-sync="1">Sincronizar Chess.com</button>
          <label class="btn" for="file-input">Importar PGN</label>
        </div>
      </div>`;
  }

  function holeButtons(start) {
    return holeActions
      .slice(start)
      .map((action, offset) => {
        const cls = action.primary ? ' class="primary"' : "";
        return `<button type="button"${cls} data-home-act="${start + offset}">${escapeHtml(action.label)}</button>`;
      })
      .join("");
  }

  function holesHtml() {
    const holes = typeof getHoles === "function" ? getHoles() : { own: [], opp: [], cards: [] };
    holeActions = [];
    const rows = [];

    (holes.own || []).forEach((row) => {
      const start = holeActions.length;
      holeActions.push(
        { type: "train", key: row.trainKey, label: "Treinar", primary: true },
        { type: "exit", color: row.color, path: row.path, filter: row.filter, label: "Ver saída" }
      );
      rows.push(`
        <div class="home-hole">
          <div class="home-hole-main">
            <span class="home-hole-kind">Saída sua</span>
            <strong>${escapeHtml(row.title)}</strong>
            <span>Você saiu com ${escapeHtml(row.san)} em vez de ${escapeHtml(joinOu(row.instead))} · ${escapeHtml(formatDate(row.date))}${row.number ? ` · #${row.number}` : ""}</span>
          </div>
          <div class="home-hole-actions">${holeButtons(start)}</div>
        </div>`);
    });

    (holes.opp || []).forEach((row) => {
      const start = holeActions.length;
      holeActions.push(
        { type: "train", key: row.trainKey, label: "Treinar", primary: true },
        { type: "exit", color: row.color, path: row.path, filter: row.filter, label: "Ver saída" }
      );
      const where = row.mode === "line" ? "na linha, o seu lance ainda não foi treinado" : "o seu lance nessa posição ainda não foi treinado";
      rows.push(`
        <div class="home-hole">
          <div class="home-hole-main">
            <span class="home-hole-kind">Adversário saiu</span>
            <strong>${escapeHtml(row.title)}</strong>
            <span>Saiu com ${escapeHtml(row.san)} em vez de ${escapeHtml(joinOu(row.instead))} · ${where} · ${escapeHtml(formatDate(row.date))}${row.number ? ` · #${row.number}` : ""}</span>
          </div>
          <div class="home-hole-actions">${holeButtons(start)}</div>
        </div>`);
    });

    (holes.cards || []).forEach((card) => {
      const start = holeActions.length;
      holeActions.push({ type: "card", id: card.id, label: "Abrir ficha", primary: true });
      rows.push(`
        <div class="home-hole">
          <div class="home-hole-main">
            <span class="home-hole-kind">Ficha</span>
            <strong>${escapeHtml(card.title)}</strong>
            <span>Ainda não percorrida do início ao fim da linha principal.</span>
          </div>
          <div class="home-hole-actions">${holeButtons(start)}</div>
        </div>`);
    });

    const canTrain = (holes.own || []).length + (holes.opp || []).length > 0;
    const trainAll = canTrain ? `<a href="#" data-home-act="all">Treinar</a>` : "";
    if (!rows.length) {
      return `
        <div class="home-holes">
          <h2 class="panel-label">Estudar hoje</h2>
          <div class="panel home-clear">
            <strong>Nada pendente</strong>
            <p>Quando uma partida sair do repertório, ou uma ficha ainda não tiver sido percorrida, o buraco aparece aqui.</p>
          </div>
        </div>`;
    }
    return `
      <div class="home-holes">
        <div class="panel-label-row">
          <h2 class="panel-label">Estudar hoje</h2>
          ${trainAll}
        </div>
        <div class="panel home-hole-list">${rows.join("")}</div>
      </div>`;
  }

  function render() {
    const games = getGames();
    const name = getMyName();
    const greeting = name ? `Olá, ${escapeHtml(name)}` : "Olá";
    if (!games.length) {
      root.innerHTML = `<h1 class="page-title">${greeting}</h1>${holesHtml()}${emptyHtml()}`;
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
      ${holesHtml()}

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
    const sync = event.target.closest("[data-sync]");
    if (sync) {
      event.preventDefault();
      if (typeof onSync === "function") onSync();
      return;
    }
    const act = event.target.closest("[data-home-act]");
    if (act) {
      event.preventDefault();
      if (act.dataset.homeAct === "all") {
        if (typeof onTrain === "function") onTrain(null);
        return;
      }
      const action = holeActions[Number(act.dataset.homeAct)];
      if (!action) return;
      if (action.type === "train" && typeof onTrain === "function") onTrain(action.key);
      else if (action.type === "exit" && typeof onOpenExit === "function") {
        onOpenExit({ color: action.color, path: action.path, filter: action.filter });
      } else if (action.type === "card" && typeof onOpenCard === "function") onOpenCard(action.id);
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

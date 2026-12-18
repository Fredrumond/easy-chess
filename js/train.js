import { escapeHtml, formatDate } from "./util.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import { scanExits, trainPool } from "./exits.js?v=20261128";

const TRAIN_KEY = "easy_chess_train_v1";
const SESSION_CAP = 12;

function loadTrained() {
  try {
    const raw = JSON.parse(localStorage.getItem(TRAIN_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (_) {
    return {};
  }
}

function saveTrained(map) {
  try {
    localStorage.setItem(TRAIN_KEY, JSON.stringify(map));
  } catch (_) {}
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function joinOu(list) {
  const items = [...new Set((list || []).filter(Boolean))];
  if (!items.length) return "a linha";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ou ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ou ${items[items.length - 1]}`;
}

function joinE(list) {
  const items = [...new Set((list || []).filter(Boolean))];
  if (!items.length) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} e ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

export function createTrainPage(deps) {
  const { getGames, getMyName, myColor, getGameSans, onOpenExit, onOpenGame, onHome } = deps;
  let trainOpen = false;
  let session = null;

  function pool() {
    const exits = scanExits(getGames(), getMyName(), myColor, getGameSans);
    return trainPool(exits);
  }

  function trainedSet() {
    return new Set(Object.keys(loadTrained()));
  }

  function markTrained(key) {
    if (!key) return;
    const map = loadTrained();
    if (map[key]) return;
    map[key] = Date.now();
    saveTrained(map);
  }

  function buildItems(focusKey) {
    const items = pool();
    const trained = trainedSet();
    const fresh = [];
    const done = [];
    for (const item of items) (trained.has(item.key) ? done : fresh).push(item);
    shuffle(fresh);
    shuffle(done);
    let list = fresh.concat(done);
    if (focusKey) {
      const hit = items.find((item) => item.key === focusKey);
      if (hit) list = [hit, ...list.filter((item) => item.key !== hit.key)];
    }
    return list.slice(0, SESSION_CAP);
  }

  function begin(focusKey) {
    const items = buildItems(focusKey);
    session = items.length
      ? { items, index: 0, sel: null, status: "ask", note: "", tryMove: null, fenAfter: null, done: false }
      : { items: [], index: 0, done: false, empty: true };
    render();
  }

  function item() {
    return session && session.items[session.index] ? session.items[session.index] : null;
  }

  function resetItem() {
    if (!session) return;
    session.sel = null;
    session.status = "ask";
    session.note = "";
    session.tryMove = null;
    session.fenAfter = null;
  }

  function step(dir) {
    if (!session || session.empty) return;
    const next = session.index + dir;
    if (next < 0 || next >= session.items.length) return;
    session.index = next;
    resetItem();
    render();
  }

  function askText(current) {
    if (current.mode === "line") {
      return `O adversário saiu com ${current.played}. O tabuleiro mostra a linha, se esse lance não tivesse saído. Qual é o seu lance aqui?`;
    }
    if (current.mode === "back") {
      return `O adversário jogou ${current.played} e a posição continua no repertório. Qual é o seu lance?`;
    }
    return `Nesta posição você jogou ${current.played}. Qual é o lance do repertório?`;
  }

  function scoreText() {
    const done = session.items.filter((row) => row.result != null);
    const first = done.filter((row) => row.result === "first").length;
    if (!done.length) return "Nenhum lance conferido ainda.";
    return `De primeira: ${first} de ${done.length} conferidos.`;
  }

  function render() {
    const root = document.getElementById("train-root");
    const page = document.getElementById("train-page");
    if (!root || !page) return;
    if (!session) {
      page.classList.remove("drilling");
      root.innerHTML = "";
      return;
    }
    if (session.empty) {
      page.classList.remove("drilling");
      root.innerHTML = `
        <div class="train-intro">
          <h2>Treino do repertório</h2>
          <p>A sessão sai das suas partidas: posições em que você deixou o livro, ou em que o adversário saiu e o repertório ainda tem um lance seu. Sem saída, não há o que treinar.</p>
        </div>
        <p class="study-empty">Nenhuma saída do repertório nas partidas salvas. Quando uma partida sair da linha, o treino abre nessa posição.</p>`;
      return;
    }
    if (session.done) {
      page.classList.remove("drilling");
      const first = session.items.filter((row) => row.result === "first").length;
      const hit = session.items.filter((row) => row.result === "first" || row.result === "later").length;
      root.innerHTML = `
        <div class="train-intro">
          <h2>Sessão concluída</h2>
          <p>De primeira: ${first} de ${session.items.length}. Acertou em algum momento: ${hit} de ${session.items.length}. O que foi acertado sai da lista de posições ainda não treinadas.</p>
        </div>
        <div class="drill-actions">
          <button type="button" class="primary" data-train-act="again">Treinar de novo</button>
          <button type="button" data-train-act="home">Voltar ao início</button>
        </div>`;
      return;
    }

    page.classList.add("drilling");
    const current = item();
    const side = current.color === "black" ? "pretas" : "brancas";
    const where = [
      joinE(current.names),
      current.number ? "partida #" + current.number : "",
      current.opponent ? "vs " + current.opponent : "",
      formatDate(current.date),
    ]
      .filter(Boolean)
      .join(" · ");
    const solved = session.status === "right" || session.status === "shown";
    const cardKind = session.status === "right" ? "k-right" : session.status === "wrong" ? "k-wrong" : session.status === "shown" ? "k-shown" : "";
    const feedbackKind = session.status === "right" ? "right" : session.status === "wrong" ? "wrong" : "";
    const last = session.index >= session.items.length - 1;
    const openGame = current.gameId
      ? `<button type="button" data-train-act="game">Abrir partida #${escapeHtml(current.number || "—")}</button>`
      : "";
    root.innerHTML = `
      <div class="study-layout">
        <div class="study-board-col">
          <div class="board-wrap drill-board${solved ? " locked" : ""}" id="train-board"></div>
          <div class="controls">
            <button type="button" data-train-act="prev" ${session.index <= 0 ? "disabled" : ""}>Anterior</button>
            <span>${session.index + 1} de ${session.items.length}</span>
            <button type="button" data-train-act="next" ${last ? "disabled" : ""}>Próximo</button>
          </div>
        </div>
        <div>
          <article class="study-card drill-card ${cardKind}">
            <p class="study-kicker">${escapeHtml(where)}</p>
            <h3>Jogam as ${side}. Lance do repertório.</h3>
            <p class="study-explain">${escapeHtml(askText(current))}</p>
            <p class="drill-feedback ${feedbackKind}">${escapeHtml(session.note || "")}</p>
            <div class="drill-actions">
              ${solved ? "" : `<button type="button" data-train-act="show">Mostrar resposta</button>`}
              ${solved && !last ? `<button type="button" class="primary" data-train-act="next">Próximo exercício</button>` : ""}
              ${solved && last ? `<button type="button" class="primary" data-train-act="finish">Concluir</button>` : ""}
              ${solved ? `<button type="button" data-train-act="retry">Ver de novo</button>` : ""}
              <button type="button" data-train-act="exit">Ver saída</button>
              ${solved ? openGame : ""}
            </div>
          </article>
          <div class="study-summary" style="margin-top:0.7rem">
            <p class="drill-score">${escapeHtml(scoreText())}</p>
            <p class="study-muted">Vale qualquer lance aceito pelo repertório nesta posição. A sessão junta no máximo ${SESSION_CAP} saídas, as que você ainda não acertou primeiro.</p>
          </div>
        </div>
      </div>`;
    paintBoard();
  }

  function paintBoard() {
    const board = document.getElementById("train-board");
    const current = item();
    if (!board || !current) return;
    const orientation = current.color === "black" ? "black" : "white";
    if (session.status === "right" && session.fenAfter && session.tryMove) {
      renderBoard(board, session.fenAfter, null, orientation, { good: session.tryMove });
      return;
    }
    if (session.status === "shown" && session.fenAfter && current.from) {
      renderBoard(board, session.fenAfter, null, orientation, { good: { from: current.from, to: current.to } });
      return;
    }
    let dots = [];
    if (session.sel && session.status !== "shown") {
      try {
        dots = new Chess(current.fen).moves({ square: session.sel, verbose: true }).map((m) => m.to);
      } catch (_) {}
    }
    const bad = session.status === "wrong" ? session.tryMove : null;
    renderBoard(board, current.fen, null, orientation, { sel: session.sel, dots, bad });
  }

  function markResult(ok) {
    const current = item();
    if (!current || current.result != null) return;
    current.result = ok ? "first" : "miss";
  }

  function clickSquare(sq) {
    const current = item();
    if (!current || session.status === "right" || session.status === "shown") return;
    let chess;
    try {
      chess = new Chess(current.fen);
    } catch (_) {
      return;
    }
    if (session.sel) {
      const legal = chess.moves({ square: session.sel, verbose: true }).filter((m) => m.to === sq);
      if (legal.length) {
        const from = session.sel;
        session.sel = null;
        const spec = { from, to: sq };
        if (legal.some((m) => m.promotion)) spec.promotion = "q";
        const move = chess.move(spec);
        if (!move) return;
        judge(move, chess.fen());
        return;
      }
    }
    const piece = chess.get(sq);
    session.sel = piece && piece.color === chess.turn() && session.sel !== sq ? sq : null;
    if (session.status === "wrong") session.status = "ask";
    paintBoard();
  }

  function judge(move, fenAfter) {
    const current = item();
    session.tryMove = { from: move.from, to: move.to };
    session.fenAfter = fenAfter;
    if (current.accepted.includes(move.san)) {
      if (current.result === "miss") current.result = "later";
      else markResult(true);
      markTrained(current.key);
      session.status = "right";
      const main = current.main && current.main !== move.san ? ` O lance da linha principal é ${current.main}.` : "";
      session.note = `Certo. ${move.san} está no repertório.${main}`;
      render();
      return;
    }
    markResult(false);
    session.status = "wrong";
    session.note = `${move.san} não é o lance do repertório. Tente outro, ou mostre a resposta.`;
    render();
  }

  function showAnswer() {
    const current = item();
    if (!current) return;
    markResult(false);
    session.status = "shown";
    session.sel = null;
    session.tryMove = null;
    session.fenAfter = null;
    if (current.from && current.to) {
      try {
        const chess = new Chess(current.fen);
        const mv = chess.move({ from: current.from, to: current.to });
        if (mv) session.fenAfter = chess.fen();
      } catch (_) {}
    }
    const extra = current.mode === "me" ? ` Na partida saiu ${current.played}.` : "";
    session.note = `O repertório joga ${joinOu(current.accepted)}.${extra}`;
    render();
  }

  function openExit() {
    const current = item();
    if (!current || typeof onOpenExit !== "function") return;
    onOpenExit({
      color: current.color,
      path: current.exitPath,
      filter: current.mode === "me" ? "me" : "opp",
    });
  }

  function handleKey(e) {
    if (!session || session.empty || session.done) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    } else if (e.key === "Escape") {
      onHome();
    }
  }

  function setOpen(open) {
    trainOpen = !!open;
    if (!open) return;
    if (!session) begin(null);
    else render();
  }

  const trainPageEl = document.getElementById("train-page");
  if (trainPageEl) trainPageEl.addEventListener("click", (event) => {
    const sq = event.target.closest("#train-board [data-sq]");
    if (sq) {
      clickSquare(sq.dataset.sq);
      return;
    }
    const btn = event.target.closest("[data-train-act]");
    if (!btn || !session) return;
    const act = btn.dataset.trainAct;
    if (act === "next") step(1);
    else if (act === "prev") step(-1);
    else if (act === "show") showAnswer();
    else if (act === "retry") {
      resetItem();
      render();
    } else if (act === "again") begin(null);
    else if (act === "finish") {
      session.done = true;
      render();
    } else if (act === "exit") openExit();
    else if (act === "game") {
      const current = item();
      if (current && current.gameId) onOpenGame(current.gameId, current.ply);
    } else if (act === "home") onHome();
  });

  return {
    isOpen: () => trainOpen,
    setOpen,
    render,
    start(focusKey) {
      begin(focusKey || null);
    },
    invalidate() {
      session = null;
      if (trainOpen) begin(null);
    },
    trainedSet,
    handleKey,
  };
}

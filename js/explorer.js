import { escapeHtml, formatDate } from "./util.js";
import { getChess } from "./chess.js";
import { renderBoard } from "./board.js";

export function createExplorerPage(deps) {
  const { getGames, getMyName, myColor, getGameSans, button, onOpenGame } = deps;
  let explorerOpen = false;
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

function explorerFenKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

function explorerBucket(result) {
  if (result === "1-0") return "w";
  if (result === "0-1") return "b";
  if (result === "1/2-1/2") return "d";
  return "u";
}

function explorerColorName(color) {
  return color === "black" ? "pretas" : "brancas";
}

function explorerTurnColor() {
  return explorerChess && explorerChess.turn() === "b" ? "black" : "white";
}

function explorerView(stat, color) {
  const win = color === "white" ? stat.w || 0 : stat.b || 0;
  const loss = color === "white" ? stat.b || 0 : stat.w || 0;
  const draw = stat.d || 0;
  const unknown = stat.u || 0;
  return { win, loss, draw, unknown, known: win + loss + draw, n: win + loss + draw + unknown };
}

function explorerPct(part, total) {
  if (!total) return "0%";
  return Math.round((100 * part) / total) + "%";
}

function explorerBar(stat, color, big) {
  const view = explorerView(stat, color);
  if (!view.known) return `<span class="ex-bar${big ? " big" : ""}" title="Sem resultado"></span>`;
  const title = `${explorerPct(view.win, view.known)} vitória · ${explorerPct(view.draw, view.known)} empate · ${explorerPct(view.loss, view.known)} derrota`;
  const parts = [];
  if (view.win) parts.push(`<i class="win" style="flex:${view.win}"></i>`);
  if (view.draw) parts.push(`<i class="draw" style="flex:${view.draw}"></i>`);
  if (view.loss) parts.push(`<i class="loss" style="flex:${view.loss}"></i>`);
  return `<span class="ex-bar${big ? " big" : ""}" title="${escapeHtml(title)}">${parts.join("")}</span>`;
}

function explorerNode() {
  if (!explorerIndex || !explorerChess) return null;
  return explorerIndex.get(explorerFenKey(explorerChess.fen())) || null;
}

function explorerBestSan() {
  const node = explorerNode();
  if (!node) return null;
  let best = null;
  let bestN = -1;
  for (const [san, mv] of node.moves) {
    const n = mv.w + mv.d + mv.b + mv.u;
    if (n > bestN) {
      best = san;
      bestN = n;
    }
  }
  return best;
}

function resetExplorerLine() {
  explorerSel = null;
  try {
    explorerChess = getChess();
  } catch (_) {
    explorerChess = null;
    explorerStack = [];
    return;
  }
  explorerStack = [{ san: null, from: null, to: null, fen: explorerChess.fen() }];
}

function explorerPushPlayed(mv) {
  explorerStack.push({ san: mv.san, from: mv.from, to: mv.to, fen: explorerChess.fen() });
  explorerSel = null;
  renderExplorer();
}

function explorerPlaySan(san) {
  if (!explorerChess || !san) return;
  const mv = explorerChess.move(san);
  if (!mv) return;
  explorerPushPlayed(mv);
}

function explorerJump(ply) {
  let chess;
  try {
    chess = getChess();
  } catch (_) {
    return;
  }
  const target = Math.max(0, Math.min(ply, explorerStack.length - 1));
  const next = [{ san: null, from: null, to: null, fen: chess.fen() }];
  for (let i = 1; i <= target; i++) {
    const mv = chess.move(explorerStack[i].san);
    if (!mv) break;
    next.push({ san: mv.san, from: mv.from, to: mv.to, fen: chess.fen() });
  }
  explorerChess = chess;
  explorerStack = next;
  explorerSel = null;
  renderExplorer();
}

function explorerForward() {
  const san = explorerBestSan();
  if (san) explorerPlaySan(san);
}

function explorerClickSquare(sq) {
  if (!explorerChess) return;
  const turn = explorerChess.turn();
  if (explorerSel) {
    const options = explorerChess.moves({ square: explorerSel, verbose: true }).filter((m) => m.to === sq);
    if (options.length) {
      const chosen = options.find((m) => !m.promotion || m.promotion === "q") || options[0];
      const spec = { from: chosen.from, to: chosen.to };
      if (chosen.promotion) spec.promotion = chosen.promotion;
      const mv = explorerChess.move(spec);
      if (mv) explorerPushPlayed(mv);
      return;
    }
  }
  const piece = explorerChess.get(sq);
  if (piece && piece.color === turn) {
    explorerSel = explorerSel === sq ? null : sq;
    renderExplorer();
    return;
  }
  if (explorerSel) {
    explorerSel = null;
    renderExplorer();
  }
}

function paintExplorerStatus() {
  const el = document.getElementById("explorer-build");
  if (!el) return;
  const side = explorerColorName(explorerColor);
  el.textContent = `Lendo as suas partidas de ${side}… ${explorerBuildCursor} de ${explorerBuildTotal}.`;
}

function explorerMineGames(color) {
  const list = [];
  for (const game of getGames()) {
    if (myColor(game) === color) list.push(game);
  }
  return list;
}

function explorerMissingMineHtml() {
  const me = (getMyName() || "").trim();
  const side = explorerColorName(explorerColor);
  if (!me) {
    return `<p class="explorer-empty">Preencha o campo Eu com o seu nome no PGN. Sem isso não dá para saber em quais partidas você jogou de ${side}.</p>`;
  }
  return `<p class="explorer-empty">Nenhuma partida em que ${escapeHtml(me)} jogou de ${side}. O nome precisa ser o mesmo do PGN.</p>`;
}

function ensureExplorerIndex() {
  if (explorerBuilding) return;
  if (explorerIndex && explorerIndexColor === explorerColor) return;
  if (typeof Chess === "undefined") return;
  const gen = explorerIndexGen;
  const color = explorerColor;
  const mine = explorerMineGames(color);
  explorerMineTotal = mine.length;
  explorerIndex = null;
  explorerIndexColor = null;
  if (!mine.length) {
    explorerIndex = new Map();
    explorerIndexColor = color;
    explorerBuilding = false;
    return;
  }
  explorerBuilding = true;
  explorerBuildCursor = 0;
  explorerBuildTotal = mine.length;
  const nodes = new Map();
  let chess;
  try {
    chess = getChess();
  } catch (_) {
    explorerBuilding = false;
    return;
  }
  let cursor = 0;
  const total = mine.length;

  function take(key) {
    let node = nodes.get(key);
    if (!node) {
      node = { w: 0, d: 0, b: 0, u: 0, moves: new Map(), refs: [] };
      nodes.set(key, node);
    }
    return node;
  }

  function step() {
    try {
    if (gen !== explorerIndexGen) return;
    const end = Math.min(total, cursor + 24);
    for (; cursor < end; cursor++) {
      const game = mine[cursor];
      try {
        const sans = getGameSans(game) || [];
        chess.reset();
        const bucket = explorerBucket(game.result);
        const seen = new Set();
        let ply = 0;
        while (ply < 600) {
          const key = explorerFenKey(chess.fen());
          if (seen.has(key)) break;
          seen.add(key);
          const node = take(key);
          node[bucket]++;
          const next = sans[ply] || "";
          node.refs.push([game.id, ply, next]);
          if (!next) break;
          const played = chess.move(next);
          if (!played) {
            node.refs[node.refs.length - 1][2] = "";
            break;
          }
          let mv = node.moves.get(played.san);
          if (!mv) {
            mv = { w: 0, d: 0, b: 0, u: 0, eloSum: 0, eloN: 0 };
            node.moves.set(played.san, mv);
          }
          mv[bucket]++;
          const elo = parseElo(ply % 2 === 0 ? game.whiteElo : game.blackElo);
          if (elo) {
            mv.eloSum += elo;
            mv.eloN++;
          }
          ply++;
        }
      } catch (err) {
        console.error("explorador", err);
      }
    }
    explorerBuildCursor = cursor;
    explorerBuildTotal = total;
    if (cursor < total) {
      paintExplorerStatus();
      setTimeout(step, 0);
    } else if (gen === explorerIndexGen && color === explorerColor) {
      explorerIndex = nodes;
      explorerIndexColor = color;
      explorerBuilding = false;
      if (explorerOpen) renderExplorer();
    }
    } catch (err) {
      explorerBuilding = false;
      console.error("explorador", err);
      const el = document.getElementById("explorer-build");
      if (el) el.textContent = "Falha ao ler as partidas.";
    }
  }

  setTimeout(step, 0);
}

function invalidateExplorerIndex() {
  explorerIndexGen++;
  explorerIndex = null;
  explorerIndexColor = null;
  explorerBuilding = false;
  if (explorerOpen) {
    ensureExplorerIndex();
    renderExplorer();
  }
}

function paintExplorerBtn() {
  if (!button) return;
  button.textContent = explorerOpen ? "Partidas" : "Explorador";
  button.classList.toggle("active-mode", explorerOpen);
  button.setAttribute("aria-pressed", explorerOpen ? "true" : "false");
}

function setExplorerOpen(open) {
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
}

function explorerOpeningHtml() {
  const turn = `Jogam as ${explorerColorName(explorerTurnColor())}`;
  const sans = [];
  for (let i = 1; i < explorerStack.length; i++) sans.push(explorerStack[i].san);
  let book = "posição inicial";
  if (sans.length && typeof OpeningBook !== "undefined" && OpeningBook.isReady()) {
    const hit = OpeningBook.detect(sans);
    book = hit ? `${hit.eco} · ${hit.name}` : "linha fora das aberturas conhecidas";
  } else if (sans.length) {
    book = "linha em construção";
  }
  return `<strong>${turn}</strong> · ${escapeHtml(book)}`;
}

function explorerControlsHtml() {
  const atStart = explorerStack.length <= 1;
  const canNext = !!explorerBestSan();
  return `
    <button type="button" data-ex-nav="start" ${atStart ? "disabled" : ""}>Início</button>
    <button type="button" data-ex-nav="back" ${atStart ? "disabled" : ""}>Voltar</button>
    <button type="button" data-ex-nav="next" ${canNext ? "" : "disabled"}>Mais jogado</button>`;
}

function explorerLineHtml() {
  let html = `<button type="button" data-ex-ply="0" class="${explorerStack.length <= 1 ? "on" : ""}">início</button>`;
  for (let i = 1; i < explorerStack.length; i++) {
    if (i % 2 === 1) html += `<span class="ex-num">${(i + 1) / 2}.</span>`;
    const on = i === explorerStack.length - 1 ? "on" : "";
    html += `<button type="button" data-ex-ply="${i}" class="${on}">${escapeHtml(explorerStack[i].san)}</button>`;
  }
  return html;
}

function explorerPlayer(name, side) {
  const text = escapeHtml(name || (side === "white" ? "Brancas" : "Pretas"));
  return side === explorerColor ? `<span class="ex-me">${text}</span>` : text;
}

function explorerResultBadge(game) {
  const result = game.result || "*";
  let kind = "unknown";
  if (result === "1/2-1/2") kind = "draw";
  else if (result === "1-0") kind = explorerColor === "white" ? "win" : "loss";
  else if (result === "0-1") kind = explorerColor === "black" ? "win" : "loss";
  const label = result === "1/2-1/2" ? "½-½" : result;
  return `<span class="badge ${kind}">${escapeHtml(label)}</span>`;
}

function explorerMovesHtml() {
  const focus = explorerColorName(explorerColor);
  if (!getGames().length && !explorerBuilding) {
    return `<div class="explorer-block"><h3>Lances mais jogados das ${focus}</h3><p class="explorer-empty">Nenhuma partida salva. Importe um PGN para ver os lances mais jogados.</p></div>`;
  }
  if (explorerBuilding || !explorerIndex || explorerIndexColor !== explorerColor) {
    const total = explorerBuildTotal || explorerMineTotal;
    return `<div class="explorer-block"><h3>Lances mais jogados das ${focus}</h3><p class="explorer-empty" id="explorer-build">Lendo as suas partidas de ${focus}… ${explorerBuildCursor} de ${total}.</p></div>`;
  }
  if (!explorerMineTotal) {
    return `<div class="explorer-block"><h3>Lances mais jogados das ${focus}</h3>${explorerMissingMineHtml()}</div>`;
  }
  const node = explorerNode();
  const turn = explorerTurnColor();
  const turnName = explorerColorName(turn);
  const mine = turn === explorerColor;
  const title = mine ? `Lances mais jogados das ${focus}` : `Respostas das ${turnName}`;
  const note = mine
    ? `O que você mais jogou de ${focus} nesta posição. A barra é o seu resultado.`
    : `O que os adversários mais jogaram contra você de ${focus}. Escolha uma resposta para ver os seus lances depois.`;
  if (!node) {
    return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${note}</p><p class="explorer-empty">Nenhuma das suas partidas de ${focus} chegou nesta posição.</p></div>`;
  }
  const reached = node.w + node.d + node.b + node.u;
  const view = explorerView(node, explorerColor);
  let resultText = "sem resultado definido";
  if (view.known) {
    resultText = `${explorerPct(view.win, view.known)} vitória, ${explorerPct(view.draw, view.known)} empate, ${explorerPct(view.loss, view.known)} derrota`;
    if (view.unknown) resultText += ` · ${view.unknown} sem resultado`;
  }
  const summary = `${reached === 1 ? "1 partida sua" : reached + " partidas suas"} de ${focus} nesta posição · ${resultText}`;
  const rows = [...node.moves.entries()].sort((a, b) => {
    const na = a[1].w + a[1].d + a[1].b + a[1].u;
    const nb = b[1].w + b[1].d + b[1].b + b[1].u;
    return nb - na || a[0].localeCompare(b[0]);
  });
  const legend = `<p class="ex-legend"><i class="win"></i> sua vitória <i class="draw"></i> empate <i class="loss"></i> sua derrota</p>`;
  if (!rows.length) {
    return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${note}</p><p class="ex-sum">${summary}</p>${explorerBar(node, explorerColor, true)}${legend}<p class="explorer-empty">As suas partidas de ${focus} terminam nesta posição.</p></div>`;
  }
  const list = rows
    .map(([san, mv], index) => {
      const n = mv.w + mv.d + mv.b + mv.u;
      const mvView = explorerView(mv, explorerColor);
      const win = mvView.known ? explorerPct(mvView.win, mvView.known) : "—";
      const elo = mv.eloN ? Math.round(mv.eloSum / mv.eloN) : 0;
      const eloHtml = elo ? `<small class="ex-elo">Ø ${elo}</small>` : "";
      const tipParts = [`${n} de ${reached} (${explorerPct(n, reached)})`];
      if (mvView.known) {
        tipParts.push(
          `${explorerPct(mvView.win, mvView.known)} vitória, ${explorerPct(mvView.draw, mvView.known)} empate, ${explorerPct(mvView.loss, mvView.known)} derrota das ${focus}`
        );
      }
      if (elo) tipParts.push(`rating médio ${elo}`);
      return `<button type="button" class="ex-move${index === 0 ? " top" : ""}" data-ex-san="${escapeHtml(san)}" title="${escapeHtml(tipParts.join(" · "))}"><span class="ex-san">${escapeHtml(san)}${eloHtml}</span>${explorerBar(mv, explorerColor)}<span class="ex-winpct">${win}</span><span class="ex-times">${n}<small>${explorerPct(n, reached)}</small></span></button>`;
    })
    .join("");
  return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${note}</p><p class="ex-sum">${summary}</p>${explorerBar(node, explorerColor, true)}${legend}<div class="ex-move-head"><span>Lance</span><span>Resultado</span><span title="Vitórias da cor escolhida">Vit.</span><span title="Vezes que o lance saiu, e a parcela desta posição">Vezes</span></div>${list}</div>`;
}

function explorerRefsHtml() {
  const focus = explorerColorName(explorerColor);
  if (explorerBuilding || !explorerIndex || explorerIndexColor !== explorerColor) {
    return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-empty">As partidas aparecem quando a leitura terminar.</p></div>`;
  }
  if (!getGames().length) {
    return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-empty">A base está vazia.</p></div>`;
  }
  if (!explorerMineTotal) {
    return `<div class="explorer-block"><h3>Partidas de referência</h3>${explorerMissingMineHtml()}</div>`;
  }
  const node = explorerNode();
  if (!node || !node.refs.length) {
    return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-empty">Nenhuma das suas partidas de ${focus} chegou nesta posição.</p></div>`;
  }
  const byId = new Map();
  for (const game of getGames()) byId.set(game.id, game);
  const rows = [];
  for (const ref of node.refs) {
    const game = byId.get(ref[0]);
    if (game) rows.push({ game, ply: ref[1], san: ref[2] });
  }
  rows.sort((a, b) => {
    const da = a.game.date || "";
    const db = b.game.date || "";
    if (da !== db) return da < db ? 1 : -1;
    return (Number(b.game.number) || 0) - (Number(a.game.number) || 0);
  });
  const shown = rows.slice(0, explorerRefShown);
  const items = shown
    .map((row) => {
      const game = row.game;
      const eloW = parseElo(game.whiteElo);
      const eloB = parseElo(game.blackElo);
      const elo = eloW && eloB ? `${eloW} vs ${eloB}` : "";
      const opening = game.eco || game.opening ? `${game.eco ? game.eco + " · " : ""}${game.opening || ""}` : "";
      const next = row.san ? `jogou ${row.san}` : "terminou aqui";
      const meta = [formatDate(game.date), elo, opening, next]
        .filter(Boolean)
        .map((part) => `<span>${escapeHtml(part)}</span>`)
        .join("");
      return `<button type="button" class="ex-ref" data-ex-open="${escapeHtml(game.id)}" data-ex-at="${row.ply}" title="Abrir a partida neste lance"><span class="ex-ref-top"><span class="players">#${game.number || "—"} · ${explorerPlayer(game.white, "white")} vs ${explorerPlayer(game.black, "black")}</span>${explorerResultBadge(game)}</span><span class="meta">${meta}</span></button>`;
    })
    .join("");
  const remaining = rows.length - shown.length;
  const more = remaining
    ? `<button type="button" class="ex-more" data-ex-more>Mostrar mais ${Math.min(40, remaining)} · ${shown.length} de ${rows.length}</button>`
    : "";
  const arrived = rows.length === 1 ? "1 partida sua chegou" : `${rows.length} partidas suas chegaram`;
  return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-note">${arrived} aqui com você de ${focus}. Clique para abrir nesse lance.</p><div class="ex-ref-list">${items}</div>${more}</div>`;
}

function renderExplorer() {
  if (!explorerOpen) return;
  if (!explorerChess) resetExplorerLine();
  const base = document.getElementById("explorer-base");
  if (base) {
    const side = explorerColorName(explorerColor);
    const n = explorerIndexColor === explorerColor ? explorerMineTotal : explorerMineGames(explorerColor).length;
    base.textContent = !((getMyName() || "").trim())
      ? "Informe seu nome no campo Eu"
      : n === 1
        ? `1 partida sua de ${side}`
        : `${n} partidas suas de ${side}`;
  }
  document.querySelectorAll("#explorer-page [data-ex-color]").forEach((btn) => {
    const on = btn.dataset.exColor === explorerColor;
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const board = document.getElementById("explorer-board");
  const opening = document.getElementById("explorer-opening");
  const controls = document.getElementById("explorer-controls");
  const line = document.getElementById("explorer-line");
  const moves = document.getElementById("explorer-moves");
  const refs = document.getElementById("explorer-refs");
  if (!board || !moves || !refs) return;
  if (!explorerChess) {
    board.innerHTML = `<p class="explorer-empty">O tabuleiro não carregou.</p>`;
    if (opening) opening.textContent = "";
    if (controls) controls.innerHTML = "";
    if (line) line.innerHTML = "";
    moves.innerHTML = `<p class="explorer-empty">Não foi possível ler as partidas.</p>`;
    refs.innerHTML = "";
    return;
  }
  const key = explorerFenKey(explorerChess.fen());
  const keyChanged = key !== explorerRefKey;
  if (keyChanged) {
    explorerRefKey = key;
    explorerRefShown = 30;
  }
  const last = explorerStack[explorerStack.length - 1];
  const highlight = last && last.from ? { from: last.from, to: last.to } : null;
  const dots = explorerSel
    ? [...new Set(explorerChess.moves({ square: explorerSel, verbose: true }).map((m) => m.to))]
    : [];
  renderBoard(board, explorerChess.fen(), highlight, explorerColor, { sel: explorerSel, dots });
  if (opening) opening.innerHTML = explorerOpeningHtml();
  if (controls) controls.innerHTML = explorerControlsHtml();
  if (line) line.innerHTML = explorerLineHtml();
  moves.innerHTML = explorerMovesHtml();
  refs.innerHTML = explorerRefsHtml();
  if (keyChanged) {
    const list = refs.querySelector(".ex-ref-list");
    if (list) list.scrollTop = 0;
  }
}


  function handleKey(e) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      explorerJump(explorerStack.length - 2);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      explorerForward();
    } else if (e.key === "Home") {
      e.preventDefault();
      explorerJump(0);
    }
  }

document.getElementById("explorer-page").addEventListener("click", (event) => {
  const colorBtn = event.target.closest("[data-ex-color]");
  if (colorBtn) {
    const next = colorBtn.dataset.exColor === "black" ? "black" : "white";
    if (next === explorerColor) return;
    explorerColor = next;
    explorerSel = null;
    invalidateExplorerIndex();
    return;
  }
  const navBtn = event.target.closest("[data-ex-nav]");
  if (navBtn) {
    const act = navBtn.dataset.exNav;
    if (act === "start") explorerJump(0);
    else if (act === "back") explorerJump(explorerStack.length - 2);
    else if (act === "next") explorerForward();
    return;
  }
  const moreBtn = event.target.closest("[data-ex-more]");
  if (moreBtn) {
    explorerRefShown += 40;
    renderExplorer();
    return;
  }
  const openBtn = event.target.closest("[data-ex-open]");
  if (openBtn) {
    const id = openBtn.dataset.exOpen;
    const ply = Number(openBtn.dataset.exAt) || 0;
    onOpenGame(id, ply);
    return;
  }
  const plyBtn = event.target.closest("[data-ex-ply]");
  if (plyBtn) {
    explorerJump(Number(plyBtn.dataset.exPly) || 0);
    return;
  }
  const moveBtn = event.target.closest("[data-ex-san]");
  if (moveBtn) {
    explorerPlaySan(moveBtn.dataset.exSan);
    return;
  }
  const sq = event.target.closest("#explorer-board [data-sq]");
  if (sq) explorerClickSquare(sq.dataset.sq);
});

  return {
    isOpen: () => explorerOpen,
    setOpen: setExplorerOpen,
    render: renderExplorer,
    invalidate: invalidateExplorerIndex,
    resetLine: resetExplorerLine,
    handleKey,
  };
}

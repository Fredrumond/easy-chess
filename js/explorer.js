import { copyPlainText, escapeHtml, formatDate } from "./util.js?v=20261128";
import { getChess } from "./chess.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import { bookForColor, listRepertoire } from "./repertoire.js?v=20261230";
import { createStudy, findStudyWithPosition, getStudy, notesAt, pathToPosition } from "./studies.js?v=20261230";
import { gamesGateHtml } from "./account-session.js?v=20261230f";

export function createExplorerPage(deps) {
  const { getGames, getGamesViewState, getMyName, myColor, getGameSans, onOpenGame, onOpenStudy, showToast, onRetryGames, getStudiesStatus, persistStudy } = deps;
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
let explorerExit = "all";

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

function explorerBook() {
  if (!explorerChess) return null;
  return bookForColor(explorerColor, explorerChess.fen());
}

function joinPt(names) {
  if (!names || !names.length) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

function bookMovePhrase(book) {
  const groups = new Map();
  for (const san of book.accepted) {
    const label = joinPt(book.lines.get(san) || book.names);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(san);
  }
  const entries = [...groups.entries()];
  const who = book.mine ? "Você joga" : "O adversário joga";
  if (entries.length === 1) return `${entries[0][0]}. ${who} ${entries[0][1].join(" ou ")}.`;
  const verb = book.mine ? "você joga" : "o adversário joga";
  return entries.map(([label, sans]) => `${label}: ${verb} ${sans.join(" ou ")}`).join(". ") + ".";
}

function classifyBookMove(book, san) {
  if (!book) return null;
  if (!san || book.accepted.includes(san)) return "line";
  return book.mine ? "me" : "opp";
}

function exitLabel(book, san, kind) {
  const base = EXIT_LABEL[kind];
  if (!base) return "";
  if (kind !== "line" || !book || book.names.length < 2) return base;
  const lines = book.lines.get(san) || [];
  if (!lines.length || lines.length === book.names.length) return base;
  return `${base} · ${joinPt(lines)}`;
}

function explorerIntroText() {
  const white = [];
  const black = [];
  for (const rep of listRepertoire()) {
    if (rep.color === "black") black.push(rep.name);
    else white.push(rep.name);
  }
  const bits = [];
  if (white.length) bits.push(`${joinPt(white)} de brancas`);
  if (black.length) bits.push(`${joinPt(black)} de pretas`);
  const base = "Escolha a cor com que você jogou. Só entram partidas em que o seu nome está dessa cor.";
  if (!bits.length) return `${base} Cada lance mostra o que você jogou nessa posição.`;
  const where = `Nas posições do repertório (${bits.join("; ")})`;
  return `${base} ${where}, cada lance marca se a partida ainda está na linha, se você saiu ou se o adversário saiu. Filtre a lista para ver só as saídas.`;
}

const EXIT_LABEL = { line: "na linha", me: "você saiu", opp: "adversário saiu" };

function exitMarkHtml(kind, label) {
  const text = label || EXIT_LABEL[kind];
  if (!text) return "";
  return `<span class="ex-mark ${kind}">${text}</span>`;
}

function bookStatusSentence(book, counts) {
  const head = bookMovePhrase(book);
  if (!counts) return head;
  const mine = counts.me === 1 ? "1 saída sua" : `${counts.me} saídas suas`;
  const opp = counts.opp === 1 ? "1 saída do adversário" : `${counts.opp} saídas do adversário`;
  return `${head} ${counts.line} na linha, ${mine}, ${opp}.`;
}

function emptyMoveStat() {
  return { w: 0, d: 0, b: 0, u: 0, eloSum: 0, eloN: 0 };
}

function explorerMoveRows(node, book) {
  const rows = node ? [...node.moves.entries()] : [];
  if (!book) {
    rows.sort((a, b) => {
      const na = a[1].w + a[1].d + a[1].b + a[1].u;
      const nb = b[1].w + b[1].d + b[1].b + b[1].u;
      return nb - na || a[0].localeCompare(b[0]);
    });
    return rows;
  }
  const have = new Set(rows.map(([san]) => san));
  for (const san of book.accepted) {
    if (!have.has(san)) rows.push([san, emptyMoveStat()]);
  }
  const order = book.accepted;
  rows.sort((a, b) => {
    const ia = order.indexOf(a[0]);
    const ib = order.indexOf(b[0]);
    const aIn = ia >= 0;
    const bIn = ib >= 0;
    if (aIn !== bIn) return aIn ? -1 : 1;
    if (aIn && bIn) return ia - ib;
    const na = a[1].w + a[1].d + a[1].b + a[1].u;
    const nb = b[1].w + b[1].d + b[1].b + b[1].u;
    return nb - na || a[0].localeCompare(b[0]);
  });
  return rows;
}

function explorerBookForward() {
  const book = explorerBook();
  if (book && book.move) explorerPlaySan(book.move);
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
          node.refs[node.refs.length - 1][2] = played.san;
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

function setExplorerOpen(open) {
  explorerOpen = open;
  if (!open) return;
  if (!explorerChess) resetExplorerLine();
  ensureExplorerIndex();
  renderExplorer();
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
  const line = explorerBook();
  if (line) book += ` · ${bookMovePhrase(line)}`;
  return `<strong>${turn}</strong> · ${escapeHtml(book)}`;
}

function explorerControlsHtml() {
  const atStart = explorerStack.length <= 1;
  const canNext = !!explorerBestSan();
  const line = explorerBook();
  const bookMove = line && line.move;
  let bookTitle = "Fora do repertório";
  if (bookMove) bookTitle = `Lance do repertório: ${bookMove}`;
  else if (line) {
    bookTitle = line.accepted
      .map((san) => {
        const names = joinPt(line.lines.get(san) || []);
        return names ? `${san} (${names})` : san;
      })
      .join(" ou ");
  }
  return `
    <button type="button" data-ex-nav="start" ${atStart ? "disabled" : ""}>Início</button>
    <button type="button" data-ex-nav="back" ${atStart ? "disabled" : ""}>Voltar</button>
    <button type="button" data-ex-nav="next" ${canNext ? "" : "disabled"}>Mais jogado</button>
    <button type="button" data-ex-nav="book" ${bookMove ? "" : "disabled"} title="${escapeHtml(bookTitle)}">Linha</button>
    <button type="button" data-ex-nav="pgn" ${atStart ? "disabled" : ""} title="Copiar os lances desta linha em PGN">Copiar PGN</button>
    ${explorerStudyButtonHtml()}`;
}

function explorerStudyHit() {
  if (!explorerChess) return null;
  return findStudyWithPosition(explorerColor, explorerChess.fen());
}

function explorerStudyButtonHtml() {
  const hit = explorerStudyHit();
  if (hit) {
    return `<button type="button" data-ex-nav="study" title="Abrir o estudo “${escapeHtml(hit.study.name)}” nesta posição">Abrir estudo</button>`;
  }
  return `<button type="button" class="primary" data-ex-nav="study" title="Criar um estudo de ${explorerColorName(explorerColor)} a partir desta linha">Estudar daqui</button>`;
}

function explorerDefaultStudyName(sans) {
  const side = explorerColorName(explorerColor);
  if (sans.length && typeof OpeningBook !== "undefined" && OpeningBook.isReady()) {
    const hit = OpeningBook.detect(sans);
    if (hit && hit.name) return `${hit.name} (${side})`;
  }
  return `Estudo de ${side}`;
}

function explorerStudy() {
  if (!explorerChess || typeof onOpenStudy !== "function") return;
  const hit = explorerStudyHit();
  if (hit) {
    onOpenStudy(hit.study.id, hit.path);
    return;
  }
  const status = typeof getStudiesStatus === "function" ? getStudiesStatus() : "";
  if (status !== "ready" && status !== "empty") {
    if (typeof showToast === "function") {
      showToast(
        status === "signed-out"
          ? "Entre na conta para criar um estudo."
          : "Não foi possível criar o estudo. Tente de novo.",
        true
      );
    }
    return;
  }
  const sans = explorerSans();
  const study = createStudy({ name: explorerDefaultStudyName(sans), color: explorerColor, moves: sans });
  if (typeof persistStudy === "function") {
    void persistStudy(study).then((result) => {
      if (result && result.ok === false && typeof showToast === "function") showToast(result.message, true);
    });
  }
  if (typeof showToast === "function") showToast("Estudo criado.");
  onOpenStudy(study.id, sans);
}

function explorerStudyNotesHtml() {
  if (!explorerChess) return "";
  const hits = notesAt(explorerColor, explorerChess.fen());
  if (!hits.length) return "";
  return hits
    .map(
      ({ study, text }) =>
        `<div class="study-note-card"><div class="study-note-head"><strong>${escapeHtml(study.name)}</strong><button type="button" data-ex-study="${escapeHtml(study.id)}">Abrir</button></div><p>${escapeHtml(text)}</p></div>`
    )
    .join("");
}

function explorerSans() {
  const sans = [];
  for (let i = 1; i < explorerStack.length; i++) sans.push(explorerStack[i].san);
  return sans;
}

function pgnHeaderValue(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function explorerLinePgn() {
  const sans = explorerSans();
  let eco = "";
  let opening = "";
  if (sans.length && typeof OpeningBook !== "undefined" && OpeningBook.isReady()) {
    const hit = OpeningBook.detect(sans);
    if (hit) {
      eco = hit.eco || "";
      opening = hit.name || "";
    }
  }
  const headers = [
    '[Event "Easy Chess"]',
    '[Site "Easy Chess"]',
    '[Date "????.??.??"]',
    '[Round "-"]',
    '[White "?"]',
    '[Black "?"]',
    '[Result "*"]',
  ];
  if (eco) headers.push(`[ECO "${pgnHeaderValue(eco)}"]`);
  if (opening) headers.push(`[Opening "${pgnHeaderValue(opening)}"]`);
  const moves = [];
  for (let i = 0; i < sans.length; i += 2) {
    const num = i / 2 + 1;
    moves.push(sans[i + 1] ? `${num}. ${sans[i]} ${sans[i + 1]}` : `${num}. ${sans[i]}`);
  }
  return `${headers.join("\n")}\n\n${moves.join(" ")} *\n`;
}

function copyExplorerPgn() {
  if (explorerStack.length <= 1) return;
  copyPlainText(explorerLinePgn()).then(
    () => {
      if (typeof showToast === "function") showToast("PGN copiado.");
    },
    () => {
      if (typeof showToast === "function") showToast("Não foi possível copiar o PGN.", true);
    }
  );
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
  const book = explorerBook();
  const turn = explorerTurnColor();
  const turnName = explorerColorName(turn);
  const mine = turn === explorerColor;
  const title = mine ? `Lances mais jogados das ${focus}` : `Respostas das ${turnName}`;
  let note = mine
    ? `O que você mais jogou de ${focus} nesta posição. A barra é o seu resultado.`
    : `O que os adversários mais jogaram contra você de ${focus}. Escolha uma resposta para ver os seus lances depois.`;
  if (book) note += ` ${bookMovePhrase(book)} Fora disso é saída.`;
  if (!node && !book) {
    return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${escapeHtml(note)}</p><p class="explorer-empty">Nenhuma das suas partidas de ${focus} chegou nesta posição.</p></div>`;
  }
  const stat = node || { w: 0, d: 0, b: 0, u: 0 };
  const reached = stat.w + stat.d + stat.b + stat.u;
  const view = explorerView(stat, explorerColor);
  let resultText = "sem resultado definido";
  if (view.known) {
    resultText = `${explorerPct(view.win, view.known)} vitória, ${explorerPct(view.draw, view.known)} empate, ${explorerPct(view.loss, view.known)} derrota`;
    if (view.unknown) resultText += ` · ${view.unknown} sem resultado`;
  }
  const summary = reached
    ? `${reached === 1 ? "1 partida sua" : reached + " partidas suas"} de ${focus} nesta posição · ${resultText}`
    : `Nenhuma partida sua de ${focus} nesta posição`;
  const rows = explorerMoveRows(node, book);
  const legend = `<p class="ex-legend"><i class="win"></i> sua vitória <i class="draw"></i> empate <i class="loss"></i> sua derrota</p>`;
  if (!rows.length) {
    return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${escapeHtml(note)}</p><p class="ex-sum">${escapeHtml(summary)}</p>${explorerBar(stat, explorerColor, true)}${legend}<p class="explorer-empty">As suas partidas de ${focus} terminam nesta posição.</p></div>`;
  }
  const list = rows
    .map(([san, mv], index) => {
      const n = mv.w + mv.d + mv.b + mv.u;
      const mvView = explorerView(mv, explorerColor);
      const win = mvView.known ? explorerPct(mvView.win, mvView.known) : "—";
      const elo = mv.eloN ? Math.round(mv.eloSum / mv.eloN) : 0;
      const eloHtml = elo ? `<small class="ex-elo">Ø ${elo}</small>` : "";
      const kind = book ? classifyBookMove(book, san) : null;
      const mark = kind ? `<small class="ex-mark ${kind}">${escapeHtml(exitLabel(book, san, kind))}</small>` : "";
      const cls = [kind === "line" ? "book" : "", !book && index === 0 ? "top" : ""].filter(Boolean).join(" ");
      const tipParts = [];
      if (n && reached) tipParts.push(`${n} de ${reached} (${explorerPct(n, reached)})`);
      else if (kind === "line") tipParts.push("lance do repertório, sem partida sua");
      if (mvView.known) {
        tipParts.push(
          `${explorerPct(mvView.win, mvView.known)} vitória, ${explorerPct(mvView.draw, mvView.known)} empate, ${explorerPct(mvView.loss, mvView.known)} derrota das ${focus}`
        );
      }
      if (elo) tipParts.push(`rating médio ${elo}`);
      if (kind === "line") {
        const lines = book.lines.get(san) || [];
        tipParts.push(lines.length ? `ainda na linha (${joinPt(lines)})` : "ainda na linha");
      }
      else if (kind === "me") tipParts.push("você saiu da linha");
      else if (kind === "opp") tipParts.push("o adversário saiu da linha");
      return `<button type="button" class="ex-move${cls ? " " + cls : ""}" data-ex-san="${escapeHtml(san)}"${kind ? ` data-ex-kind="${kind}"` : ""} title="${escapeHtml(tipParts.join(" · "))}"><span class="ex-san">${escapeHtml(san)}${eloHtml}${mark}</span>${explorerBar(mv, explorerColor)}<span class="ex-winpct">${win}</span><span class="ex-times">${n}<small>${reached ? explorerPct(n, reached) : "—"}</small></span></button>`;
    })
    .join("");
  return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${escapeHtml(note)}</p><p class="ex-sum">${escapeHtml(summary)}</p>${explorerBar(stat, explorerColor, true)}${legend}<div class="ex-move-head"><span>Lance</span><span>Resultado</span><span title="Vitórias da cor escolhida">Vit.</span><span title="Vezes que o lance saiu, e a parcela desta posição">Vezes</span></div>${list}</div>`;
}

function compareRefDate(a, b) {
  const da = a.game.date || "";
  const db = b.game.date || "";
  if (da !== db) return da < db ? 1 : -1;
  return (Number(b.game.number) || 0) - (Number(a.game.number) || 0);
}

function explorerRefRows() {
  const node = explorerNode();
  if (!node || !node.refs.length) return [];
  const byId = new Map();
  for (const game of getGames()) byId.set(game.id, game);
  const rows = [];
  for (const ref of node.refs) {
    const game = byId.get(ref[0]);
    if (game) rows.push({ game, ply: ref[1], san: ref[2] });
  }
  return rows;
}

function annotateExits(rows, book) {
  if (!book) return rows;
  return rows.map((row) => ({ ...row, kind: classifyBookMove(book, row.san) }));
}

function exitFilterHtml(counts) {
  const total = counts.line + counts.me + counts.opp;
  const items = [
    ["all", "Todas", total],
    ["line", "Na linha", counts.line],
    ["me", "Você saiu", counts.me],
    ["opp", "Adversário saiu", counts.opp],
  ];
  return `<div class="ex-exit-filter" role="group" aria-label="Filtrar saídas do repertório">${items
    .map(([id, label, n]) => {
      const on = explorerExit === id;
      return `<button type="button" data-ex-exit="${id}" class="${on ? "on" : ""}" aria-pressed="${on ? "true" : "false"}">${escapeHtml(label)}<span>${n}</span></button>`;
    })
    .join("")}</div>`;
}

function exitEmptyHtml(book, filter) {
  if (book && filter === "me" && !book.mine) {
    return `<p class="explorer-empty">Aqui é a vez do adversário. As suas saídas aparecem nas posições em que você joga.</p>`;
  }
  if (book && filter === "opp" && book.mine) {
    return `<p class="explorer-empty">Aqui é a sua vez. As saídas do adversário aparecem nas posições em que ele joga.</p>`;
  }
  if (filter === "me") {
    return `<p class="explorer-empty">Nenhuma partida em que você tenha abandonado o lance previsto nesta posição.</p>`;
  }
  if (filter === "opp") {
    return `<p class="explorer-empty">Nenhuma partida em que o adversário tenha jogado fora da linha nesta posição.</p>`;
  }
  if (filter === "line") return `<p class="explorer-empty">Nenhuma partida seguiu a linha nesta posição.</p>`;
  return `<p class="explorer-empty">Nenhuma partida nesta posição.</p>`;
}

function explorerRefButton(row, book) {
  const game = row.game;
  const eloW = parseElo(game.whiteElo);
  const eloB = parseElo(game.blackElo);
  const elo = eloW && eloB ? `${eloW} vs ${eloB}` : "";
  const opening = game.eco || game.opening ? `${game.eco ? game.eco + " · " : ""}${game.opening || ""}` : "";
  let next = row.san ? `jogou ${row.san}` : "terminou aqui";
  if (book && row.kind === "line") next = row.san ? `seguiu ${row.san}` : "terminou na linha";
  else if (book && row.kind === "me") next = `você saiu com ${row.san}`;
  else if (book && row.kind === "opp") next = `adversário saiu com ${row.san}`;
  const meta = [formatDate(game.date), elo, opening, next]
    .filter(Boolean)
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join("");
  const mark = book && row.kind ? exitMarkHtml(row.kind, exitLabel(book, row.san, row.kind)) : "";
  const kindAttr = book && row.kind ? ` data-ex-kind="${row.kind}"` : "";
  return `<button type="button" class="ex-ref" data-ex-open="${escapeHtml(game.id)}" data-ex-at="${row.ply}"${kindAttr} title="Abrir a partida neste lance"><span class="ex-ref-top"><span class="players">#${game.number || "—"} · ${explorerPlayer(game.white, "white")} vs ${explorerPlayer(game.black, "black")}</span><span class="ex-ref-marks">${mark}${explorerResultBadge(game)}</span></span><span class="meta">${meta}</span></button>`;
}

function renderExitGroups(rows, book) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.san || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const instead = escapeHtml(book.accepted.join(" ou "));
  let budget = explorerRefShown;
  let html = "";
  let shown = 0;
  for (const [san, list] of ordered) {
    if (budget <= 0) break;
    list.sort(compareRefDate);
    const slice = list.slice(0, budget);
    const title = san ? escapeHtml(san) : "terminou aqui";
    const count = list.length === 1 ? "1 partida" : `${list.length} partidas`;
    html += `<h4 class="ex-exit-head"><span class="ex-exit-title">${title}</span><span class="ex-exit-meta">${count} · em vez de ${instead}</span></h4>`;
    html += slice.map((row) => explorerRefButton(row, book)).join("");
    budget -= slice.length;
    shown += slice.length;
  }
  return { html, shown };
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
  const book = explorerBook();
  const rows = annotateExits(explorerRefRows(), book);
  if (!rows.length) {
    const lead = book ? `<p class="explorer-note">${escapeHtml(bookStatusSentence(book))}</p>` : "";
    return `<div class="explorer-block"><h3>Partidas de referência</h3>${lead}<p class="explorer-empty">Nenhuma das suas partidas de ${focus} chegou nesta posição.</p></div>`;
  }
  rows.sort(compareRefDate);
  const counts = { line: 0, me: 0, opp: 0 };
  if (book) {
    for (const row of rows) {
      if (counts[row.kind] != null) counts[row.kind]++;
    }
  }
  const filtered = book && explorerExit !== "all" ? rows.filter((row) => row.kind === explorerExit) : rows;
  const arrived = rows.length === 1 ? "1 partida sua chegou" : `${rows.length} partidas suas chegaram`;
  let note = `${arrived} aqui com você de ${focus}. Clique para abrir nesse lance.`;
  if (book) note = `${bookStatusSentence(book, counts)} ${note}`;
  const filter = book ? exitFilterHtml(counts) : "";
  if (!filtered.length) {
    return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-note">${escapeHtml(note)}</p>${filter}${exitEmptyHtml(book, explorerExit)}</div>`;
  }
  const grouped = book && (explorerExit === "me" || explorerExit === "opp");
  let items = "";
  let shownCount = 0;
  if (grouped) {
    const rendered = renderExitGroups(filtered, book);
    items = rendered.html;
    shownCount = rendered.shown;
  } else {
    const shown = filtered.slice(0, explorerRefShown);
    items = shown.map((row) => explorerRefButton(row, book)).join("");
    shownCount = shown.length;
  }
  const remaining = filtered.length - shownCount;
  const more = remaining
    ? `<button type="button" class="ex-more" data-ex-more>Mostrar mais ${Math.min(40, remaining)} · ${shownCount} de ${filtered.length}</button>`
    : "";
  return `<div class="explorer-block"><h3>Partidas de referência</h3><p class="explorer-note">${escapeHtml(note)}</p>${filter}<div class="ex-ref-list">${items}</div>${more}</div>`;
}

function renderExplorer() {
  if (!explorerOpen) return;
  const status = typeof getGamesViewState === "function" ? getGamesViewState() : "ready";
  const gate = document.getElementById("explorer-gate");
  const main = document.getElementById("explorer-main");
  if (status !== "ready") {
    if (gate) {
      gate.hidden = false;
      gate.innerHTML = `<h1 class="page-title">Explorador</h1>${gamesGateHtml(status, escapeHtml)}`;
    }
    if (main) main.hidden = true;
    return;
  }
  if (gate) {
    gate.hidden = true;
    gate.innerHTML = "";
  }
  if (main) main.hidden = false;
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
  const studyNotes = document.getElementById("explorer-study");
  if (studyNotes) studyNotes.innerHTML = explorerStudyNotesHtml();
  const intro = document.getElementById("explorer-intro");
  if (intro) intro.textContent = explorerIntroText();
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

const intro = document.getElementById("explorer-intro");
if (intro) intro.textContent = explorerIntroText();

document.getElementById("explorer-page").addEventListener("click", (event) => {
  const retry = event.target.closest("[data-retry-games]");
  if (retry) {
    event.preventDefault();
    if (typeof onRetryGames === "function") onRetryGames();
    return;
  }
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
    else if (act === "book") explorerBookForward();
    else if (act === "pgn") copyExplorerPgn();
    else if (act === "study") explorerStudy();
    return;
  }
  const studyBtn = event.target.closest("[data-ex-study]");
  if (studyBtn) {
    const study = getStudy(studyBtn.dataset.exStudy);
    if (study && explorerChess && typeof onOpenStudy === "function") {
      onOpenStudy(study.id, pathToPosition(study, explorerChess.fen()));
    }
    return;
  }
  const exitBtn = event.target.closest("[data-ex-exit]");
  if (exitBtn) {
    const next = exitBtn.dataset.exExit;
    if (next !== explorerExit && (next === "all" || next === "line" || next === "me" || next === "opp")) {
      explorerExit = next;
      explorerRefShown = 30;
      renderExplorer();
    }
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

  function openAt(spec) {
    const color = spec && spec.color === "black" ? "black" : "white";
    const filter = spec && (spec.filter === "me" || spec.filter === "opp") ? spec.filter : "all";
    if (color !== explorerColor) {
      explorerColor = color;
      explorerIndexGen++;
      explorerIndex = null;
      explorerIndexColor = null;
      explorerBuilding = false;
    }
    explorerExit = filter;
    resetExplorerLine();
    const path = spec && Array.isArray(spec.path) ? spec.path : [];
    for (const san of path) {
      if (!explorerChess) break;
      const mv = explorerChess.move(san);
      if (!mv) break;
      explorerStack.push({ san: mv.san, from: mv.from, to: mv.to, fen: explorerChess.fen() });
    }
    explorerSel = null;
    explorerRefShown = 30;
    explorerRefKey = "";
    if (explorerOpen) {
      ensureExplorerIndex();
      renderExplorer();
    }
  }

  return {
    isOpen: () => explorerOpen,
    setOpen: setExplorerOpen,
    render: renderExplorer,
    invalidate: invalidateExplorerIndex,
    resetLine: resetExplorerLine,
    openAt,
    handleKey,
  };
}

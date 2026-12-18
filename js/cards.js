import { escapeHtml } from "./util.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import { getRepertoire } from "./repertoire.js?v=20261128";

export function createCardsPage(deps) {
  const { onFilter, onStudy } = deps;
const CARDS_KEY = "easy_chess_cards_v1";
const STUDY_CARDS = Array.isArray(window.STUDY_CARDS) ? window.STUDY_CARDS : [];
let cardsOpen = false;
let cardsPrefs = loadCardsPrefs();
let cardView = null;
let openFromStart = false;
const cardLineCache = new Map();

function loadCardsPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(CARDS_KEY) || "{}");
    return {
      cardId: raw.cardId || "",
      done: raw.done && typeof raw.done === "object" ? raw.done : {},
      walked: raw.walked && typeof raw.walked === "object" ? raw.walked : {},
    };
  } catch (_) {
    return { cardId: "", done: {}, walked: {} };
  }
}

function saveCardsPrefs() {
  try {
    localStorage.setItem(CARDS_KEY, JSON.stringify(cardsPrefs));
  } catch (_) {}
}

function currentCard() {
  return STUDY_CARDS.find((c) => c.id === cardsPrefs.cardId) || STUDY_CARDS[0] || null;
}

function cardColor(card) {
  const rep = getRepertoire(card.id);
  return rep ? rep.color : card.color;
}

function cardLineSource(card, key) {
  const rep = getRepertoire(card.id);
  if (key === "setup") {
    if (!rep || !card.setup) return null;
    return { title: card.setup.title, moves: rep.main, startFen: rep.startFen, played: true };
  }
  const [kind, idx] = key.split(":");
  if (kind === "line") {
    const item = rep && rep.variants[Number(idx)];
    if (!item) return null;
    return { title: item.title, moves: item.moves, startFen: rep.startFen, played: true };
  }
  const list = kind === "plan" ? card.plans : card.tactics;
  const item = list && list[Number(idx)];
  if (!item || !item.moves) return null;
  return { title: kind === "plan" ? `Plano ${item.key}: ${item.title}` : item.title, moves: item.moves };
}

function buildCardLine(card, key) {
  const cacheKey = card.id + "|" + key;
  if (cardLineCache.has(cacheKey)) return cardLineCache.get(cacheKey);
  const src = cardLineSource(card, key);
  if (!src) return null;
  if (src.played) {
    const played = { key, title: src.title, startFen: src.startFen, moves: src.moves };
    cardLineCache.set(cacheKey, played);
    return played;
  }
  const chess = new Chess();
  const startFen = chess.fen();
  const moves = [];
  for (const entry of src.moves) {
    const san = Array.isArray(entry) ? entry[0] : entry;
    const res = chess.move(san);
    if (!res) {
      console.error("Ficha: lance ilegal", card.id, key, san);
      break;
    }
    moves.push({ san: res.san, note: Array.isArray(entry) ? entry[1] || "" : "", from: res.from, to: res.to, fen: chess.fen() });
  }
  const line = { key, title: src.title, startFen, moves };
  cardLineCache.set(cacheKey, line);
  return line;
}

function cardLineText(card, key) {
  const line = buildCardLine(card, key);
  if (!line) return "";
  return line.moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : "") + m.san).join(" ");
}

function setCardsOpen(open) {
  cardsOpen = open;
  if (open) renderCards();
}

function loadCardLine(key, ply) {
  const card = currentCard();
  if (!card) return;
  const line = buildCardLine(card, key);
  if (!line) return;
  const at = ply == null ? line.moves.length : ply;
  cardView = { cardId: card.id, line, ply: at, sawStart: line.key === "setup" && at === 0 };
  document.querySelectorAll("#cards-root [data-card-line]").forEach((el) => {
    el.classList.toggle("on", el.dataset.cardLine === key);
  });
  paintCardBoard();
}

function stepCard(delta) {
  if (!cardView) return;
  setCardPly(cardView.ply + delta);
}

function noteWalk() {
  if (!cardView || cardView.line.key !== "setup") return;
  if (cardView.ply === 0) cardView.sawStart = true;
  if (!cardView.sawStart || cardView.ply < cardView.line.moves.length) return;
  const id = cardView.cardId;
  if (!cardsPrefs.walked) cardsPrefs.walked = {};
  if (cardsPrefs.walked[id]) return;
  cardsPrefs.walked[id] = true;
  saveCardsPrefs();
}

function setCardPly(ply) {
  if (!cardView) return;
  cardView.ply = Math.max(0, Math.min(cardView.line.moves.length, ply));
  noteWalk();
  paintCardBoard();
}

function paintCardBoard() {
  const boardEl = document.getElementById("card-board");
  if (!boardEl || !cardView) return;
  const { line, ply } = cardView;
  const card = currentCard();
  const move = ply > 0 ? line.moves[ply - 1] : null;
  renderBoard(boardEl, move ? move.fen : line.startFen, move ? { from: move.from, to: move.to } : null, card ? cardColor(card) : "white");

  document.getElementById("card-line-title").textContent = line.title;
  let movesHtml = "";
  line.moves.forEach((m, i) => {
    if (i % 2 === 0) movesHtml += `<span class="num">${i / 2 + 1}.</span>`;
    const cls = [i + 1 === ply ? "on" : "", m.note ? "has-note" : ""].filter(Boolean).join(" ");
    movesHtml += `<button type="button" data-card-ply="${i + 1}" class="${cls}">${escapeHtml(m.san)}</button>`;
  });
  const movesEl = document.getElementById("card-line-moves");
  movesEl.innerHTML = movesHtml;
  const onBtn = movesEl.querySelector("button.on");
  if (onBtn) onBtn.scrollIntoView({ block: "nearest" });

  const noteEl = document.getElementById("card-note");
  let note = "";
  if (!move) note = "Posição inicial. Use ← e → (ou os botões) para percorrer a linha.";
  else if (move.note) note = `<strong>${Math.ceil(ply / 2)}.${ply % 2 === 0 ? ".." : ""} ${escapeHtml(move.san)}</strong> — ${escapeHtml(move.note)}`;
  noteEl.innerHTML = note || "Sem comentário neste lance.";
  noteEl.classList.toggle("empty", !move || !move.note);

  document.querySelector('[data-card-step="start"]').disabled = ply === 0;
  document.querySelector('[data-card-step="-1"]').disabled = ply === 0;
  document.querySelector('[data-card-step="1"]').disabled = ply >= line.moves.length;
  document.querySelector('[data-card-step="end"]').disabled = ply >= line.moves.length;
}

function renderCards() {
  const menu = document.getElementById("cards-menu");
  const root = document.getElementById("cards-root");
  if (!menu || !root) return;
  const card = currentCard();
  if (!card) {
    menu.innerHTML = "";
    root.innerHTML = '<p class="study-empty">Nenhuma ficha disponível.</p>';
    return;
  }
  menu.innerHTML = STUDY_CARDS.map((c) => {
    const color = cardColor(c);
    return `<button type="button" data-card-select="${escapeHtml(c.id)}" class="${c.id === card.id ? "on" : ""}">
      <span>${escapeHtml(c.title)}</span>
      <small>${color === "black" ? "Pretas" : "Brancas"} · ${escapeHtml(c.eco || "")}</small>
    </button>`;
  }).join("");
  root.innerHTML = renderCardHtml(card);
  root.querySelectorAll("[data-mini-board]").forEach((el) => {
    const line = buildCardLine(card, el.dataset.miniBoard);
    const last = line && line.moves[line.moves.length - 1];
    if (last) renderBoard(el, last.fen, { from: last.from, to: last.to }, cardColor(card));
  });
  const keep = cardView && cardView.cardId === card.id ? cardView : null;
  loadCardLine(keep ? keep.line.key : "setup", keep ? keep.ply : undefined);
  if (openFromStart) {
    openFromStart = false;
    setCardPly(0);
  }
}

function renderCardHtml(card) {
  const rep = getRepertoire(card.id);
  const color = cardColor(card);
  const list = (items, cls) => `<ul${cls ? ` class="${cls}"` : ""}>${items.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>`;
  const done = new Set(cardsPrefs.done[card.id] || []);
  const variants = rep ? rep.variants : [];

  const lines = variants
    .map(
      (l, i) => `<button type="button" class="card-item" data-card-line="line:${i}">
        <span class="card-item-top"><strong>${escapeHtml(l.title)}</strong>${l.tag ? `<span class="card-tag t-${escapeHtml(l.tag)}">${escapeHtml(l.tag)}</span>` : ""}</span>
        <span class="card-item-moves">${escapeHtml(cardLineText(card, "line:" + i))}</span>
        <span class="card-item-text">${escapeHtml(l.idea)}</span>
      </button>`
    )
    .join("");

  const plans = card.plans
    .map(
      (p, i) => `<button type="button" class="card-plan tone-${escapeHtml(p.tone || "green")}" data-card-line="plan:${i}">
        <strong>${escapeHtml(p.key)}. ${escapeHtml(p.title)}</strong>
        <span class="card-plan-body">
          <div class="board-wrap" data-mini-board="plan:${i}"></div>
          ${list(p.bullets || [])}
        </span>
        <span class="card-item-text">${escapeHtml(p.idea)}</span>
      </button>`
    )
    .join("");

  const tactics = card.tactics
    .map((t, i) => {
      const inner = `<span class="card-item-top"><strong>${escapeHtml(t.title)}</strong>${t.moves ? '<span class="card-tag">ver</span>' : ""}</span>
        ${t.moves ? `<span class="card-item-moves">${escapeHtml(cardLineText(card, "tactic:" + i))}</span>` : ""}
        <span class="card-item-text">${escapeHtml(t.text)}</span>`;
      return t.moves
        ? `<button type="button" class="card-item" data-card-line="tactic:${i}">${inner}</button>`
        : `<div class="card-item btn" style="cursor:default">${inner}</div>`;
    })
    .join("");

  const checklist = card.checklist
    .map((t) => `<li><label><input type="checkbox" data-card-check /><span>${escapeHtml(t)}</span></label></li>`)
    .join("");
  const order = card.studyOrder
    .map(
      (t, i) => `<li><label><input type="checkbox" data-card-progress="${i}" ${done.has(i) ? "checked" : ""} /><span>${i + 1}. ${escapeHtml(t)}</span></label></li>`
    )
    .join("");

  return `
    <div class="card-head">
      <div>
        <h2>${escapeHtml(card.title)}</h2>
        <p>${escapeHtml(card.subtitle || "")}</p>
        <div class="card-meta">ECO ${escapeHtml(card.eco || "—")} · ${color === "black" ? "Pretas" : "Brancas"}</div>
      </div>
      <div class="card-head-actions">
        ${rep ? '<button type="button" data-card-action="filter" title="Filtra a lista de partidas pela linha principal deste repertório">Minhas partidas</button>' : ""}
        ${rep ? '<button type="button" class="primary" data-card-action="study" title="Abre o Estudo de erros na linha principal, sem digitar a formação">Analisar meus erros</button>' : ""}
      </div>
    </div>
    <div class="card-layout">
      <div class="card-board-col">
        <div class="card-line-title" id="card-line-title"></div>
        <div class="board-wrap" id="card-board"></div>
        <div class="card-controls">
          <button type="button" data-card-step="start" title="Início (Home)">⏮</button>
          <button type="button" data-card-step="-1" title="Voltar (←)">◀</button>
          <button type="button" data-card-step="1" title="Avançar (→)">▶</button>
          <button type="button" data-card-step="end" title="Fim (End)">⏭</button>
        </div>
        <div class="card-line-moves" id="card-line-moves"></div>
        <div class="card-note" id="card-note"></div>
      </div>
      <div class="card-sections">
        <section class="card-section">
          <h3>Visão geral</h3>
          ${(card.overview || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
          <div class="card-cols">
            <div><h4>Pontos fortes</h4>${list(card.pros || [], "ok-list")}</div>
            <div><h4>Cuidados</h4>${list(card.cons || [], "bad-list")}</div>
          </div>
        </section>
        <section class="card-section">
          <h3>Objetivo</h3>
          ${list(card.objectives || [], "ok-list")}
        </section>
        <section class="card-section">
          <h3>${escapeHtml(card.setup.title)} <button type="button" data-card-line="setup" data-card-from="0">Ver no tabuleiro</button></h3>
          <p class="card-item-moves" style="color:var(--muted);font-size:0.84rem">${escapeHtml(cardLineText(card, "setup"))}</p>
          <p class="study-muted">${escapeHtml(card.setup.note || "")}</p>
          <div style="margin-top:0.55rem">${list(card.structure || [])}</div>
        </section>
        <section class="card-section">
          <h3>Como reagir às ${color === "black" ? "brancas" : "pretas"}</h3>
          <div class="card-items">${lines}</div>
        </section>
        <section class="card-section">
          <h3>Planos principais</h3>
          <div class="card-plans">${plans}</div>
        </section>
        <section class="card-section">
          <h3>Táticas e padrões</h3>
          <div class="card-items">${tactics}</div>
        </section>
        <section class="card-section">
          <h3>Erros comuns</h3>
          ${list(card.mistakes || [], "bad-list")}
        </section>
        <section class="card-section">
          <h3>Checklist da partida <button type="button" data-card-action="reset-check">Limpar</button></h3>
          <ul class="card-check">${checklist}</ul>
        </section>
        <section class="card-section">
          <h3>O que estudar primeiro <span class="card-progress" id="card-progress">${done.size}/${card.studyOrder.length}</span></h3>
          <ul class="card-check">${order}</ul>
        </section>
        ${card.tip ? `<div class="card-tip"><strong>Dica final</strong>${escapeHtml(card.tip)}</div>` : ""}
      </div>
    </div>`;
}

function runCardAction(action) {
  const card = currentCard();
  if (!card) return;
  if (action === "filter") {
    setCardsOpen(false);
    onFilter(card);
  } else if (action === "study") {
    onStudy(card);
  } else if (action === "reset-check") {
    document.querySelectorAll("#cards-root [data-card-check]").forEach((el) => {
      el.checked = false;
    });
  }
}


  function handleKey(e) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepCard(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepCard(1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setCardPly(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setCardPly(Infinity);
    }
  }

document.getElementById("cards-page").addEventListener("click", (event) => {
  const selectBtn = event.target.closest("[data-card-select]");
  if (selectBtn) {
    if (selectBtn.dataset.cardSelect !== cardsPrefs.cardId) {
      cardsPrefs.cardId = selectBtn.dataset.cardSelect;
      cardView = null;
      saveCardsPrefs();
      renderCards();
    }
    return;
  }
  const plyBtn = event.target.closest("#card-line-moves [data-card-ply]");
  if (plyBtn) {
    setCardPly(Number(plyBtn.dataset.cardPly));
    return;
  }
  const stepBtn = event.target.closest("[data-card-step]");
  if (stepBtn) {
    const step = stepBtn.dataset.cardStep;
    if (step === "start") setCardPly(0);
    else if (step === "end") setCardPly(Infinity);
    else stepCard(Number(step));
    return;
  }
  const lineBtn = event.target.closest("[data-card-line]");
  if (lineBtn) {
    const from = lineBtn.dataset.cardFrom;
    loadCardLine(lineBtn.dataset.cardLine, from == null ? undefined : Number(from));
    if (window.matchMedia("(max-width: 860px)").matches) {
      document.getElementById("card-board").scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }
  const actionBtn = event.target.closest("[data-card-action]");
  if (actionBtn) runCardAction(actionBtn.dataset.cardAction);
});

document.getElementById("cards-page").addEventListener("change", (event) => {
  const box = event.target.closest("[data-card-progress]");
  if (!box) return;
  const card = currentCard();
  if (!card) return;
  const done = new Set(cardsPrefs.done[card.id] || []);
  const idx = Number(box.dataset.cardProgress);
  if (box.checked) done.add(idx);
  else done.delete(idx);
  cardsPrefs.done[card.id] = [...done].sort((a, b) => a - b);
  saveCardsPrefs();
  const progress = document.getElementById("card-progress");
  if (progress) progress.textContent = `${done.size}/${card.studyOrder.length}`;
});

  function openCard(id) {
    if (!STUDY_CARDS.some((card) => card.id === id)) return;
    cardsPrefs.cardId = id;
    cardView = null;
    openFromStart = true;
    saveCardsPrefs();
    if (cardsOpen) renderCards();
  }

  function unwalked() {
    const walked = cardsPrefs.walked || {};
    return STUDY_CARDS.filter((card) => !walked[card.id]).map((card) => ({ id: card.id, title: card.title }));
  }

  return {
    isOpen: () => cardsOpen,
    setOpen: setCardsOpen,
    handleKey,
    openCard,
    unwalked,
  };
}

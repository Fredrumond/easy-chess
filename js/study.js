import { copyPlainText, escapeHtml } from "./util.js?v=20261128";
import { getChess } from "./chess.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";
import {
  addMove,
  cutAt,
  getStudy,
  listStudies,
  nextMoves,
  positionKey,
  promote,
  setNote,
  updateStudy,
} from "./studies.js?v=20261230";
import { studiesGateHtml } from "./account-studies.js?v=20261230b";

export function createStudyPage(deps) {
  const { onOpenExplorer, showToast, getStudiesStatus, onRetryStudies, persistStudy, persistDelete } = deps;
  const root = document.getElementById("study-root");
  let open = false;
  let studyId = null;
  let path = [];
  let chess = null;
  let stack = [];
  let sel = null;

  function colorName(color) {
    return color === "black" ? "pretas" : "brancas";
  }

  function current() {
    let study = studyId ? getStudy(studyId) : null;
    if (!study) {
      const all = listStudies();
      study = all.length ? all[all.length - 1] : null;
      studyId = study ? study.id : null;
      if (study) replay(study.lines[0] || []);
    }
    return study;
  }

  /** Refaz o tabuleiro seguindo os lances. Para no primeiro ilegal. */
  function replay(sans) {
    try {
      chess = getChess();
    } catch (_) {
      chess = null;
      stack = [];
      path = [];
      return;
    }
    stack = [{ from: null, to: null }];
    path = [];
    for (const san of sans || []) {
      const mv = chess.move(san);
      if (!mv) break;
      path.push(mv.san);
      stack.push({ from: mv.from, to: mv.to });
    }
    sel = null;
  }

  function goTo(sans) {
    replay(sans);
    render();
  }

  function saveStudy(study) {
    if (!study || typeof persistStudy !== "function") return;
    void persistStudy(study).then((result) => {
      if (result && result.ok === false) showToast(result.message, true);
    });
  }

  function play(spec) {
    const study = current();
    if (!study || !chess) return;
    const mv = chess.move(spec);
    if (!mv) return;
    const before = path.slice();
    updateStudy(study.id, (s) => addMove(s, before, mv.san));
    path.push(mv.san);
    stack.push({ from: mv.from, to: mv.to });
    sel = null;
    saveStudy(getStudy(study.id));
    render();
  }

  function forward() {
    const study = current();
    if (!study) return;
    const next = nextMoves(study, path)[0];
    if (next) goTo([...path, next]);
  }

  function clickSquare(sq) {
    if (!chess) return;
    if (sel) {
      const options = chess.moves({ square: sel, verbose: true }).filter((m) => m.to === sq);
      if (options.length) {
        const chosen = options.find((m) => !m.promotion || m.promotion === "q") || options[0];
        const spec = { from: chosen.from, to: chosen.to };
        if (chosen.promotion) spec.promotion = chosen.promotion;
        play(spec);
        return;
      }
    }
    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      sel = sel === sq ? null : sq;
      render();
      return;
    }
    if (sel) {
      sel = null;
      render();
    }
  }

  function openingText() {
    const turn = chess.turn() === "b" ? "pretas" : "brancas";
    let book = "posição inicial";
    if (path.length && typeof OpeningBook !== "undefined" && OpeningBook.isReady()) {
      const hit = OpeningBook.detect(path);
      book = hit ? `${hit.eco} · ${hit.name}` : "linha fora das aberturas conhecidas";
    } else if (path.length) {
      book = "linha em construção";
    }
    return `<strong>Jogam as ${turn}</strong> · ${escapeHtml(book)}`;
  }

  function pathHtml() {
    let html = `<button type="button" data-st-ply="0" class="${path.length ? "" : "on"}">início</button>`;
    path.forEach((san, i) => {
      if (i % 2 === 0) html += `<span class="ex-num">${i / 2 + 1}.</span>`;
      const on = i === path.length - 1 ? "on" : "";
      html += `<button type="button" data-st-ply="${i + 1}" class="${on}">${escapeHtml(san)}</button>`;
    });
    return html;
  }

  function moveLabel(ply, san, force) {
    const num = Math.floor(ply / 2) + 1;
    if (ply % 2 === 0) return `${num}. ${san}`;
    return force ? `${num}… ${san}` : san;
  }

  function samePrefix(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i;
  }

  function linesHtml(study) {
    return study.lines
      .map((line, index) => {
        let from = 0;
        for (let j = 0; j < index; j++) from = Math.max(from, samePrefix(line, study.lines[j]));
        const onLine = path.length <= line.length && samePrefix(line, path) === path.length;
        let moves = from > 0 ? `<span class="ex-num">…</span>` : "";
        for (let ply = from; ply < line.length; ply++) {
          const on = onLine && ply === path.length - 1 ? " on" : "";
          moves += `<button type="button" class="st-move${on}" data-st-line="${index}" data-st-to="${ply + 1}">${escapeHtml(moveLabel(ply, line[ply], ply === from))}</button>`;
        }
        if (!line.length) moves = `<span class="explorer-empty">Sem lances. Jogue no tabuleiro.</span>`;
        const label = index === 0 ? "Principal" : `Variante ${index + 1}`;
        const action =
          index > 0
            ? `<button type="button" class="st-link" data-st-promote-line="${index}" title="Esta linha passa a ser a principal">Tornar principal</button>`
            : "";
        return `<div class="st-line${index === 0 ? " main" : ""}"><div class="st-line-head"><span>${label}</span>${action}</div><div class="st-line-moves">${moves}</div></div>`;
      })
      .join("");
  }

  function nextHtml(study) {
    const next = nextMoves(study, path);
    const mine = (chess.turn() === "b") === (study.color === "black");
    const title = mine ? "Seus lances aqui" : "Respostas do adversário";
    const note = mine
      ? "O primeiro é o seu lance principal. Os outros também ficam aceitos no repertório."
      : "O que você já preparou contra o adversário. Jogue no tabuleiro para incluir outra resposta.";
    if (!next.length) {
      const empty = mine
        ? "Nenhum lance seu depois daqui. Jogue no tabuleiro para continuar a linha."
        : "Nenhuma resposta preparada. Jogue no tabuleiro o lance que o adversário costuma fazer.";
      return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-empty">${empty}</p></div>`;
    }
    const rows = next
      .map((san, i) => {
        const tag = i === 0 ? `<span class="ex-mark line">principal</span>` : `<span class="ex-mark">alternativa</span>`;
        const action =
          i === 0
            ? ""
            : `<button type="button" class="st-link" data-st-promote="${escapeHtml(san)}">Tornar principal</button>`;
        return `<div class="st-next"><button type="button" class="st-next-san" data-st-san="${escapeHtml(san)}">${escapeHtml(san)}</button>${tag}${action}</div>`;
      })
      .join("");
    return `<div class="explorer-block"><h3>${title}</h3><p class="explorer-note">${note}</p>${rows}</div>`;
  }

  function pickerHtml(study) {
    const all = listStudies();
    const options = all
      .map((s) => `<option value="${escapeHtml(s.id)}"${s.id === study.id ? " selected" : ""}>${escapeHtml(s.name)} · ${colorName(s.color)}</option>`)
      .join("");
    const count = all.length === 1 ? "1 estudo" : `${all.length} estudos`;
    return `<select id="study-pick" title="Trocar de estudo">${options}</select><p class="explorer-base">${count}</p>`;
  }

  function emptyHtml() {
    return `
      <div class="explorer-head"><div><h2>Estudos de repertório</h2>
        <p>Um estudo guarda as linhas que você quer jogar, com uma nota em cada posição.</p></div></div>
      <div class="explorer-block">
        <h3>Nenhum estudo ainda</h3>
        <p class="explorer-empty">No explorador, vá até a posição que você quer estudar e clique em <strong>Estudar daqui</strong>.</p>
        <p style="margin-top:0.8rem"><a class="btn primary" href="#/explorador">Abrir explorador</a></p>
      </div>`;
  }

  function render() {
    if (!open || !root) return;
    const status = typeof getStudiesStatus === "function" ? getStudiesStatus() : "ready";
    if (status === "signed-out" || status === "loading" || status === "error") {
      root.innerHTML = studiesGateHtml(status, escapeHtml);
      return;
    }
    const study = current();
    if (!study || status === "empty") {
      root.innerHTML = emptyHtml();
      return;
    }
    if (!chess) replay(path);
    if (!chess) {
      root.innerHTML = `<p class="explorer-empty">O tabuleiro não carregou.</p>`;
      return;
    }
    const fen = chess.fen();
    const note = study.notes[positionKey(fen)] || "";
    const atStart = !path.length;
    const canNext = nextMoves(study, path).length > 0;
    root.innerHTML = `
      <div class="explorer-head">
        <div>
          <h2>Estudos de repertório</h2>
          <p>Jogue no tabuleiro para incluir lances. Um lance novo no meio da linha vira variante. A nota fica presa à posição e aparece no explorador quando você chegar nela.</p>
        </div>
        <div class="explorer-tools">${pickerHtml(study)}</div>
      </div>
      <div class="explorer-layout">
        <div class="explorer-board-col">
          <div class="board-wrap" id="study-board"></div>
          <p class="explorer-opening">${openingText()}</p>
          <div class="controls">
            <button type="button" data-st-nav="start" ${atStart ? "disabled" : ""}>Início</button>
            <button type="button" data-st-nav="back" ${atStart ? "disabled" : ""}>Voltar</button>
            <button type="button" data-st-nav="next" ${canNext ? "" : "disabled"} title="Seguir o lance principal">Avançar</button>
            <button type="button" data-st-nav="cut" ${atStart ? "disabled" : ""} title="Apaga o último lance e tudo o que vem depois dele">Apagar lance</button>
            <button type="button" data-st-nav="explorer" title="Ver as suas partidas nesta posição">Ver no explorador</button>
          </div>
          <div class="explorer-line">${pathHtml()}</div>
        </div>
        <div class="explorer-panels">
          <div class="explorer-block">
            <div class="st-title">
              <input type="text" class="field" id="study-name" value="${escapeHtml(study.name)}" aria-label="Nome do estudo" />
              <span class="st-color">Você de ${colorName(study.color)}</span>
            </div>
            <div class="st-actions">
              <button type="button" data-st-nav="pgn">Copiar PGN</button>
              <button type="button" class="danger" data-st-nav="delete">Excluir estudo</button>
            </div>
          </div>
          <div class="explorer-block">
            <h3>Nota desta posição</h3>
            <p class="explorer-note">Planos, armadilhas, o que lembrar aqui. Salva sozinha.</p>
            <textarea id="study-note" class="field st-note" rows="4" placeholder="Ex.: plano é d4 e Bd3. Cuidado com Cxe5.">${escapeHtml(note)}</textarea>
          </div>
          ${nextHtml(study)}
          <div class="explorer-block">
            <h3>Linhas</h3>
            <p class="explorer-note">Clique num lance para ir até ele.</p>
            ${linesHtml(study)}
          </div>
        </div>
      </div>`;
    const last = stack[stack.length - 1];
    const highlight = last && last.from ? { from: last.from, to: last.to } : null;
    const dots = sel ? [...new Set(chess.moves({ square: sel, verbose: true }).map((m) => m.to))] : [];
    renderBoard(document.getElementById("study-board"), fen, highlight, study.color, { sel, dots });
  }

  function studyPgn(study) {
    const rootNode = { children: [], key: "" };
    for (const line of study.lines) {
      let board;
      try {
        board = getChess();
      } catch (_) {
        return "";
      }
      rootNode.key = positionKey(board.fen());
      let node = rootNode;
      for (const san of line) {
        let child = node.children.find((c) => c.san === san);
        if (!board.move(san)) break;
        if (!child) {
          child = { san, children: [], key: positionKey(board.fen()) };
          node.children.push(child);
        }
        node = child;
      }
    }
    const comment = (key) => {
      const text = study.notes[key];
      return text ? `{${text.replace(/[{}]/g, "")}}` : "";
    };
    const label = (ply, san, force) => {
      const num = Math.floor(ply / 2) + 1;
      if (ply % 2 === 0) return `${num}. ${san}`;
      return force ? `${num}... ${san}` : san;
    };
    function walk(node, ply, force, out) {
      let cur = node;
      let p = ply;
      let f = force;
      while (cur.children.length) {
        const [main, ...alts] = cur.children;
        out.push(label(p, main.san, f));
        f = false;
        const c = comment(main.key);
        if (c) {
          out.push(c);
          f = true;
        }
        for (const alt of alts) {
          const sub = [label(p, alt.san, true)];
          const ac = comment(alt.key);
          if (ac) sub.push(ac);
          walk(alt, p + 1, !!ac, sub);
          out.push(`(${sub.join(" ")})`);
          f = true;
        }
        cur = main;
        p++;
      }
    }
    const out = [];
    const start = comment(rootNode.key);
    if (start) out.push(start);
    walk(rootNode, 0, false, out);
    const esc = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const headers = [
      `[Event "${esc(study.name)}"]`,
      '[Site "Easy Chess"]',
      '[Date "????.??.??"]',
      '[Round "-"]',
      `[White "${study.color === "white" ? "Eu" : "?"}"]`,
      `[Black "${study.color === "black" ? "Eu" : "?"}"]`,
      '[Result "*"]',
    ];
    return `${headers.join("\n")}\n\n${out.join(" ")} *\n`;
  }

  function copyPgn(study) {
    copyPlainText(studyPgn(study)).then(
      () => showToast("PGN do estudo copiado."),
      () => showToast("Não foi possível copiar o PGN.", true)
    );
  }

  if (root) {
    root.addEventListener("click", (event) => {
      const study = current();
      if (!study) return;
      const nav = event.target.closest("[data-st-nav]");
      if (nav) {
        const act = nav.dataset.stNav;
        if (act === "start") goTo([]);
        else if (act === "back") goTo(path.slice(0, -1));
        else if (act === "next") forward();
        else if (act === "cut") {
          updateStudy(study.id, (s) => cutAt(s, path));
          saveStudy(getStudy(study.id));
          goTo(path.slice(0, -1));
        } else if (act === "explorer") onOpenExplorer({ color: study.color, path: path.slice() });
        else if (act === "pgn") copyPgn(study);
        else if (act === "delete") {
          if (!confirm(`Excluir o estudo “${study.name}”? As notas dele também somem.`)) return;
          if (typeof persistDelete !== "function") return;
          void persistDelete(study.id).then((result) => {
            if (result && result.ok === false) {
              showToast(result.message, true);
              return;
            }
            studyId = null;
            chess = null;
            render();
            showToast("Estudo excluído.");
          });
        }
        return;
      }
      const ply = event.target.closest("[data-st-ply]");
      if (ply) {
        goTo(path.slice(0, Number(ply.dataset.stPly) || 0));
        return;
      }
      const lineMove = event.target.closest("[data-st-line]");
      if (lineMove) {
        const line = study.lines[Number(lineMove.dataset.stLine)] || [];
        goTo(line.slice(0, Number(lineMove.dataset.stTo) || 0));
        return;
      }
      const promoteLine = event.target.closest("[data-st-promote-line]");
      if (promoteLine) {
        const line = study.lines[Number(promoteLine.dataset.stPromoteLine)];
        if (line) {
          updateStudy(study.id, (s) => promote(s, line));
          saveStudy(getStudy(study.id));
          render();
        }
        return;
      }
      const promoteMove = event.target.closest("[data-st-promote]");
      if (promoteMove) {
        updateStudy(study.id, (s) => promote(s, [...path, promoteMove.dataset.stPromote]));
        saveStudy(getStudy(study.id));
        render();
        return;
      }
      const san = event.target.closest("[data-st-san]");
      if (san) {
        goTo([...path, san.dataset.stSan]);
        return;
      }
      const sq = event.target.closest("#study-board [data-sq]");
      if (sq) clickSquare(sq.dataset.sq);
    });

    root.addEventListener("click", (event) => {
      const retry = event.target.closest("[data-retry-studies]");
      if (!retry || typeof onRetryStudies !== "function") return;
      event.preventDefault();
      onRetryStudies();
    });

    root.addEventListener("input", (event) => {
      if (event.target.id !== "study-note" || !studyId || !chess) return;
      setNote(studyId, chess.fen(), event.target.value);
      saveStudy(getStudy(studyId));
    });

    root.addEventListener("change", (event) => {
      if (event.target.id === "study-pick") {
        const study = getStudy(event.target.value);
        if (!study) return;
        studyId = study.id;
        goTo(study.lines[0] || []);
      } else if (event.target.id === "study-name" && studyId) {
        const name = event.target.value.trim();
        if (!name) {
          render();
          return;
        }
        updateStudy(studyId, (s) => {
          s.name = name;
        });
        saveStudy(getStudy(studyId));
        render();
      }
    });
  }

  function handleKey(e) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(path.slice(0, -1));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      forward();
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo([]);
    }
  }

  function openAt(id, sans) {
    const study = getStudy(id);
    if (!study) return;
    studyId = study.id;
    replay(Array.isArray(sans) ? sans : study.lines[0] || []);
    render();
  }

  return {
    isOpen: () => open,
    setOpen(next) {
      open = next;
      if (open) render();
    },
    render,
    openAt,
    handleKey,
  };
}

import { escapeHtml, formatDate } from "./util.js?v=20261128";
import { getChess } from "./chess.js?v=20261128";
import { buildPositions } from "./game.js?v=20261128";
import { renderBoard } from "./board.js?v=20261128";

export function createCompare(deps) {
  const {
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
    getListOpen,
    toggleList,
    leaveCompare,
  } = deps;
  let comparePly = {};

/**
 * Primeiro ply em que as partidas selecionadas deixam de ter o mesmo SAN.
 * Retorna { ply, moveNumber, sans: string[] } ou null se idênticas no limite.
 */
function findDivergence(selectedGames) {
  if (selectedGames.length < 2) return null;
  const histories = selectedGames.map((g) => {
    const chess = getChess();
    chess.load_pgn(g.pgn, { sloppy: true });
    return chess.history();
  });
  const maxLen = Math.max(...histories.map((h) => h.length));
  const limit = getMoveCount() > 0 ? Math.min(maxLen, getMoveCount() * 2) : maxLen;

  for (let i = 0; i < limit; i++) {
    const sans = histories.map((h) => h[i] || null);
    const first = sans.find((s) => s != null);
    const allSame = sans.every((s) => s === first);
    if (!allSame) {
      return {
        ply: i + 1,
        moveNumber: Math.ceil((i + 1) / 2),
        side: (i + 1) % 2 === 1 ? "Brancas" : "Pretas",
        sans: sans.map((s) => s || "—"),
      };
    }
  }
  return null;
}

function maxPlyForCompareLimit(posLength) {
  // limite de lances completos; 0 / "todos" => partida inteira
  if (!getMoveCount() || getMoveCount() < 0) return posLength - 1;
  return Math.min(getMoveCount() * 2, posLength - 1);
}

function selectedCompareGames() {
  return selectedGames();
}

/** Define o mesmo ply em todas as partidas da comparação (respeitando o limite de cada uma). */
function setComparePlyAll(ply) {
  selectedCompareGames().forEach((g) => {
    const pos = buildPositions(g.pgn);
    const limitPly = maxPlyForCompareLimit(pos.length);
    comparePly[g.id] = Math.max(0, Math.min(ply, limitPly));
  });
}

/** Avança/volta 1 ply em todas ao mesmo tempo. */
function stepCompareAll(delta) {
  const selected = selectedCompareGames();
  if (!selected.length) return;
  // usa a menor posição atual como referência para manter alinhadas
  let base = Infinity;
  selected.forEach((g) => {
    base = Math.min(base, comparePly[g.id] ?? 0);
  });
  if (!Number.isFinite(base)) base = 0;
  setComparePlyAll(base + delta);
  renderCompare();
}

function renderCompare() {
  cancelStudy();
  const selected = selectedCompareGames();
  if (selected.length < 2) {
    exitCompare();
    return;
  }

  const divergence = findDivergence(selected);

  // default ply: divergência (se houver), senão padrão marcado, senão fim do limite
  selected.forEach((g) => {
    const pos = buildPositions(g.pgn);
    const limitPly = maxPlyForCompareLimit(pos.length);
    if (comparePly[g.id] == null) {
      const marked = Object.keys(g.patterns || {})
        .map(Number)
        .filter((p) => p > 0 && p <= limitPly)
        .sort((a, b) => a - b)[0];
      comparePly[g.id] = divergence?.ply || marked || limitPly;
    } else {
      comparePly[g.id] = Math.max(0, Math.min(comparePly[g.id], limitPly));
    }
  });

  const presetValues = [5, 8, 10, 12, 15, 20];
  const limitOptions = presetValues
    .map(
      (n) =>
        `<option value="${n}" ${Number(getMoveCount()) === n ? "selected" : ""}>${n} lances</option>`
    )
    .join("");

  /** Classes visuais: caminho comum = roxo; divergência = laranja forte; marcação manual prevalece (exceto diverge). */
  function compareMoveClasses(ply, manualPat, currentPly, hasSan) {
    if (!hasSan) return "";
    const parts = [];
    if (currentPly === ply) parts.push("active-cell");
    if (divergence && divergence.ply === ply) {
      parts.push("diverge-cell");
    } else if (manualPat) {
      parts.push("pat-" + manualPat);
    } else if (!divergence || ply < divergence.ply) {
      parts.push("auto-shared");
    }
    return parts.join(" ");
  }

  const cols = selected
    .map((g) => {
      const pos = buildPositions(g.pgn);
      const limitPly = maxPlyForCompareLimit(pos.length);
      const ply = Math.max(0, Math.min(comparePly[g.id] || 0, limitPly));
      comparePly[g.id] = ply;
      const out = outcomeForMe(g);

      let rows = "";
      const totalMoves = Math.ceil((pos.length - 1) / 2);
      const showMoves =
        !getMoveCount() || getMoveCount() < 0
          ? totalMoves
          : Math.min(getMoveCount(), totalMoves);

      for (let n = 1; n <= showMoves; n++) {
        const wPly = n * 2 - 1;
        const bPly = n * 2;
        const w = pos[wPly];
        const b = pos[bPly];
        const wPat = (g.patterns && g.patterns[wPly]) || "";
        const bPat = (g.patterns && g.patterns[bPly]) || "";
        rows += `<tr>
          <td style="color:#888;text-align:right;width:1.6rem">${n}</td>
          <td class="${compareMoveClasses(wPly, wPat, ply, !!w)}" data-gid="${g.id}" data-ply="${wPly}"${w ? hintAttr(g, wPly) : ""}>${w ? escapeHtml(w.san) : ""}</td>
          <td class="${compareMoveClasses(bPly, bPat, ply, !!b)}" data-gid="${g.id}" data-ply="${bPly}"${b ? hintAttr(g, bPly) : ""}>${b ? escapeHtml(b.san) : ""}</td>
        </tr>`;
      }

      const openingShort = g.eco
        ? escapeHtml(g.eco)
        : g.opening
          ? escapeHtml(String(g.opening).split(":")[0].slice(0, 28))
          : "";

      return `
        <article class="compare-col" data-col="${g.id}">
          <div class="col-head">
            <div class="col-num">${g.number || "—"}</div>
            <div class="col-meta">
              <div class="who">Eu</div>
              <div class="when">${escapeHtml(formatDate(g.date))}${openingShort ? " · " + openingShort : ""}</div>
            </div>
          </div>
          <div class="result-bar ${out.kind}">${escapeHtml(out.label)}</div>
          <div class="moves-scroll">
            <table class="compare-moves">
              <thead><tr><th></th><th>Brancas</th><th>Pretas</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="col-nav">
            <button type="button" data-nav="prev" data-gid="${g.id}">◀</button>
            <button type="button" data-nav="next" data-gid="${g.id}">▶</button>
            <span style="font-size:0.72rem;align-self:center;color:#555">${ply}/${limitPly}</span>
          </div>
          <div class="compare-board-wrap">
            <div class="board-wrap" id="cboard-${g.id}"></div>
          </div>
        </article>`;
    })
    .join("");

  const sharedUntil = divergence ? divergence.ply - 1 : null;
  const divergeHtml = divergence
    ? `<div class="divergence-banner">
        <span>
          <span style="display:inline-block;width:0.7rem;height:0.7rem;border-radius:3px;background:var(--pat-padrao);vertical-align:-1px;margin-right:0.25rem"></span>
          Padrão comum até o lance <strong>${Math.ceil(sharedUntil / 2)}</strong>
          · divergem em <strong>${divergence.moveNumber}</strong> (${divergence.side}):
          ${divergence.sans.map((s) => `<strong>${escapeHtml(s)}</strong>`).join(" ≠ ")}
        </span>
        <button type="button" id="btn-goto-diverge">Ir à divergência</button>
      </div>`
    : `<div class="divergence-banner same">
        <span>
          <span style="display:inline-block;width:0.7rem;height:0.7rem;border-radius:3px;background:var(--pat-padrao);vertical-align:-1px;margin-right:0.25rem"></span>
          Mesmo caminho nos lances exibidos (todo o trecho em <strong>padrão</strong>).
        </span>
      </div>`;

  workspace.innerHTML = `
    <div class="compare-view" id="compare-view">
      ${divergeHtml}
      <div class="compare-toolbar">
        <button type="button" id="btn-compare-list" class="${getListOpen() ? "active-mode" : ""}" aria-pressed="${getListOpen() ? "true" : "false"}" title="${getListOpen() ? "Ocultar a lista" : "Mostrar a lista de partidas"}">${getListOpen() ? "Ocultar lista" : "Lista"}</button>
        <label class="move-limit" title="Quantos lances iniciais exibir na comparação">
          Exibir
          <select id="compare-move-select">
            ${limitOptions}
            <option value="custom" ${!presetValues.includes(Number(getMoveCount())) && getMoveCount() > 0 ? "selected" : ""}>outro…</option>
            <option value="0" ${!getMoveCount() ? "selected" : ""}>todos</option>
          </select>
          <input type="number" id="compare-move-input" min="1" max="80" value="${getMoveCount() || 10}" ${!getMoveCount() || presetValues.includes(Number(getMoveCount())) ? "hidden" : ""} title="Quantidade de lances" />
        </label>
        <div class="controls" id="compare-global-nav" title="Navega todas as partidas juntas">
          <button type="button" id="btn-all-start" title="Início (todas)">⏮</button>
          <button type="button" id="btn-all-prev" title="Anterior (todas) — ←">◀</button>
          <button type="button" id="btn-all-next" title="Próximo (todas) — →">▶</button>
          <button type="button" id="btn-all-end" title="Fim do limite (todas)">⏭</button>
        </div>
        <label class="move-limit" title="Quando ativo, qualquer navegação move todas as colunas">
          <input type="checkbox" id="compare-lockstep" ${getLockstep() ? "checked" : ""} />
          Mover juntas
        </label>
        ${patternButtonsHtml()}
        <button type="button" id="btn-goto-limit">Ir ao último do limite</button>
        <button type="button" id="btn-exit-compare" title="Voltar para a partida">Sair</button>
        <span style="font-size:0.8rem;color:var(--muted)">← → navegam todas · direito marca padrão</span>
      </div>
      <div class="compare-row">${cols}</div>
    </div>`;

  selected.forEach((g) => {
    const pos = buildPositions(g.pgn);
    const ply = comparePly[g.id];
    const current = pos[ply];
    const boardEl = document.getElementById(`cboard-${g.id}`);
    renderBoard(
      boardEl,
      current.fen,
      current.from ? { from: current.from, to: current.to } : null,
      myOrientation(g)
    );
  });

  const listBtn = document.getElementById("btn-compare-list");
  listBtn.onclick = () => {
    toggleList();
    const open = getListOpen();
    listBtn.textContent = open ? "Ocultar lista" : "Lista";
    listBtn.classList.toggle("active-mode", open);
    listBtn.setAttribute("aria-pressed", open ? "true" : "false");
    listBtn.title = open ? "Ocultar a lista" : "Mostrar a lista de partidas";
  };
  document.getElementById("btn-exit-compare").onclick = () => leaveCompare();

  const selectEl = document.getElementById("compare-move-select");
  const inputEl = document.getElementById("compare-move-input");

  function applyMoveLimit(value) {
    const n = Number(value);
    setMoveCount(!n || n < 0 ? 0 : Math.max(1, Math.min(80, Math.floor(n))));
    // reposiciona tabuleiros no fim do novo limite
    selected.forEach((g) => {
      const pos = buildPositions(g.pgn);
      comparePly[g.id] = maxPlyForCompareLimit(pos.length);
    });
    persist();
    renderCompare();
  }

  selectEl.onchange = () => {
    if (selectEl.value === "custom") {
      inputEl.hidden = false;
      inputEl.focus();
      inputEl.select();
      return;
    }
    inputEl.hidden = true;
    applyMoveLimit(selectEl.value);
  };

  inputEl.onchange = () => applyMoveLimit(inputEl.value);
  inputEl.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyMoveLimit(inputEl.value);
    }
  };

  document.querySelectorAll("#pattern-bar .pat-btn").forEach((btn) => {
    btn.onclick = () => {
      setActivePattern(btn.dataset.pat);
      document.querySelectorAll("#pattern-bar .pat-btn").forEach((b) => {
        b.classList.toggle("selected", b.dataset.pat === getActivePattern());
      });
    };
  });

  document.getElementById("btn-all-start").onclick = () => {
    setComparePlyAll(0);
    renderCompare();
  };
  document.getElementById("btn-all-prev").onclick = () => stepCompareAll(-1);
  document.getElementById("btn-all-next").onclick = () => stepCompareAll(1);
  document.getElementById("btn-all-end").onclick = () => {
    selected.forEach((g) => {
      const pos = buildPositions(g.pgn);
      comparePly[g.id] = maxPlyForCompareLimit(pos.length);
    });
    renderCompare();
  };

  document.getElementById("compare-lockstep").onchange = (e) => {
    setLockstep(e.target.checked);
    persist();
    if (getLockstep()) {
      // alinha todas na posição da primeira coluna
      setComparePlyAll(comparePly[selected[0].id] || 0);
      renderCompare();
    }
  };

  document.getElementById("btn-goto-limit").onclick = () => {
    selected.forEach((g) => {
      const pos = buildPositions(g.pgn);
      comparePly[g.id] = maxPlyForCompareLimit(pos.length);
    });
    renderCompare();
  };

  const gotoDiverge = document.getElementById("btn-goto-diverge");
  if (gotoDiverge && divergence) {
    gotoDiverge.onclick = () => {
      setComparePlyAll(divergence.ply);
      renderCompare();
    };
  }

  document.querySelectorAll(".compare-moves td[data-ply]").forEach((td) => {
    td.onclick = () => {
      const ply = Number(td.dataset.ply);
      if (getLockstep()) setComparePlyAll(ply);
      else comparePly[td.dataset.gid] = ply;
      renderCompare();
    };
    td.oncontextmenu = (e) => {
      e.preventDefault();
      setPattern(td.dataset.gid, Number(td.dataset.ply), getActivePattern());
      renderCompare();
    };
  });

  document.querySelectorAll(".col-nav button").forEach((btn) => {
    btn.onclick = () => {
      if (getLockstep()) {
        stepCompareAll(btn.dataset.nav === "prev" ? -1 : 1);
        return;
      }
      const gid = btn.dataset.gid;
      const g = findGame(gid);
      const pos = buildPositions(g.pgn);
      const limitPly = maxPlyForCompareLimit(pos.length);
      let ply = comparePly[gid] || 0;
      ply = btn.dataset.nav === "prev" ? ply - 1 : ply + 1;
      comparePly[gid] = Math.max(0, Math.min(ply, limitPly));
      renderCompare();
    };
  });
}


  function resetPly() {
    comparePly = {};
  }

  function handleKey(e) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepCompareAll(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepCompareAll(1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setComparePlyAll(0);
      renderCompare();
    } else if (e.key === "End") {
      e.preventDefault();
      selectedCompareGames().forEach((g) => {
        const pos = buildPositions(g.pgn);
        comparePly[g.id] = maxPlyForCompareLimit(pos.length);
      });
      renderCompare();
    }
  }

  return { render: renderCompare, resetPly, handleKey };
}

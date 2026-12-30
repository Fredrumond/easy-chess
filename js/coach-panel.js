export const AI_DISCLAIMER = "Este texto foi gerado por inteligência artificial e pode conter erros.";

/** Análises guardadas antes da versão 2: textos longos, que ficam recolhidos. */
export const LEGACY_SECTIONS = [
  { key: "opening", title: "Abertura e princípios" },
  { key: "plans", title: "Planos estratégicos" },
  { key: "tactics", title: "Temas táticos" },
  { key: "critical", title: "Momentos críticos" },
  { key: "phases", title: "Evolução por fases" },
  { key: "evaluation", title: "Avaliação de brancas e pretas" },
  { key: "lessons", title: "Aprendizados" },
  { key: "studyPlan", title: "Plano de estudo" },
];

const STORY_SECTIONS = [
  { key: "opening", title: "A abertura" },
  { key: "plans", title: "O plano de cada lado" },
  { key: "strengths", title: "O que funcionou" },
];

const TAKEAWAY_SECTIONS = [
  { key: "lessons", title: "Para levar desta partida" },
  { key: "studyPlan", title: "O que treinar" },
];

function asText(value) {
  return value == null ? "" : String(value);
}

function asList(value) {
  return Array.isArray(value) ? value.map((item) => asText(item).trim()).filter(Boolean) : [];
}

function formatText(value, escapeHtml) {
  return escapeHtml(asText(value)).replace(/\n/g, "<br>");
}

function sectionHtml(section, value, escapeHtml) {
  let content = "";
  if (Array.isArray(value)) {
    const items = asList(value);
    if (items.length) content = `<ol>${items.map((item) => `<li>${formatText(item, escapeHtml)}</li>`).join("")}</ol>`;
  } else if (asText(value).trim()) {
    content = `<p>${formatText(value, escapeHtml)}</p>`;
  }
  if (!content) return "";
  return `<section class="coach-section"><h4>${escapeHtml(section.title)}</h4>${content}</section>`;
}

function momentHtml(moment, view, index, escapeHtml) {
  const line = (label, value) => {
    const text = formatText(value, escapeHtml);
    if (!text) return "";
    return `<p>${label ? `<strong>${label}</strong> ` : ""}${text}</p>`;
  };
  const label = view ? view.label : asText(moment?.played);
  const grade = view?.gradeLabel
    ? `<span class="coach-grade ${escapeHtml(view.grade)}">${escapeHtml(view.gradeLabel)}</span>`
    : "";
  const title = asText(moment?.title).trim();
  const legend = view
    ? `<p class="coach-legend">
        <span class="${view.marks.bad ? "bad" : "good"}">Jogado: ${escapeHtml(view.playedSan)}</span>
        ${view.bestSan ? `<span class="good">Melhor: ${escapeHtml(view.bestSan)}</span>` : ""}
      </p>`
    : "";
  return `<article class="coach-moment${view ? "" : " no-board"}">
    ${view ? `<div class="coach-diagram"><div class="board-wrap" data-coach-board="${index}"></div>${legend}</div>` : ""}
    <div class="coach-moment-text">
      <div class="coach-moment-head"><span class="coach-move">${escapeHtml(label)}</span>${grade}</div>
      ${title ? `<h5>${escapeHtml(title)}</h5>` : ""}
      ${line("", moment?.what ?? moment?.note)}
      ${line("Melhor lance:", moment?.better)}
      ${line("Lição:", moment?.lesson)}
      ${view ? `<button type="button" data-coach-ply="${view.ply}">Ver no tabuleiro</button>` : ""}
    </div>
  </article>`;
}

/** views: dados do diagrama de cada momento, na mesma ordem; null quando não há posição. */
export function coachReadyHtml(analysis, escapeHtml, views = []) {
  const body = analysis?.analysis && typeof analysis.analysis === "object" ? analysis.analysis : {};
  const isLegacy = !(Number(body.version) >= 2);
  const headline = asText(body.headline).trim();
  const summary = formatText(body.summary, escapeHtml);
  const moments = Array.isArray(analysis?.criticalMoments) ? analysis.criticalMoments : [];
  const sections = (list) => list.map((section) => sectionHtml(section, body[section.key], escapeHtml)).join("");
  const topics = [...new Set([...asList(analysis?.tacticalThemes), ...asList(analysis?.studyConcepts)])];
  const full = isLegacy ? sections(LEGACY_SECTIONS) : "";
  return `
    ${headline ? `<p class="coach-headline">${escapeHtml(headline)}</p>` : ""}
    ${summary ? `<p>${summary}</p>` : ""}
    ${
      moments.length
        ? `<section class="coach-section"><h4>Momentos-chave</h4>${moments
            .map((moment, i) => momentHtml(moment, views[i], i, escapeHtml))
            .join("")}</section>`
        : ""
    }
    ${isLegacy ? "" : sections(STORY_SECTIONS) + sections(TAKEAWAY_SECTIONS)}
    ${full ? `<details class="coach-full"><summary>Ver o texto completo</summary>${full}</details>` : ""}
    ${
      topics.length
        ? `<section class="coach-section"><h4>Temas para estudar</h4><ul class="coach-topics">${topics
            .map((topic) => `<li>${escapeHtml(topic)}</li>`)
            .join("")}</ul></section>`
        : ""
    }
    <p class="coach-disclaimer">${escapeHtml(AI_DISCLAIMER)}</p>`;
}

export function createCoachPanel(deps = {}) {
  const coach = deps.coach;
  const escapeHtml = typeof deps.escapeHtml === "function" ? deps.escapeHtml : (value) => String(value);
  const apiUrl = asText(deps.apiUrl).trim();
  const isEngineComplete =
    typeof deps.isEngineComplete === "function" ? deps.isEngineComplete : () => false;
  const momentAt = typeof deps.momentAt === "function" ? deps.momentAt : () => null;
  const renderBoard = typeof deps.renderBoard === "function" ? deps.renderBoard : null;
  const orientationOf = typeof deps.orientationOf === "function" ? deps.orientationOf : () => "white";
  const openPly = typeof deps.openPly === "function" ? deps.openPly : () => {};
  const confirmRegenerate = typeof deps.confirmRegenerate === "function" ? deps.confirmRegenerate : () => true;
  const messages = deps.messages || {};
  const engineMessage = asText(messages.engine) || "Analise a partida com o motor antes de pedir a análise do treinador.";
  const genericMessage = asText(messages.generic) || "Não foi possível gerar a análise do treinador. Tente de novo.";
  const inflight = new Map();
  let root = null;
  let fingerprint = "";
  let status = "hidden";
  let analysis = null;
  let message = "";
  let blocked = false;
  let game = null;
  let positions = [];
  let mountId = 0;
  let plyCount = 0;
  let regenerating = false;

  function regenerateHtml() {
    if (!apiUrl || blocked || !isEngineComplete(game?.engine, plyCount)) return "";
    return `<div class="coach-again">
        <button type="button" data-coach="again"${regenerating ? " disabled" : ""}>${regenerating ? "Gerando…" : "Gerar de novo"}</button>
        ${regenerating ? `<span class="coach-muted" role="status">Isso pode levar alguns minutos. A análise atual fica aqui até a nova ficar pronta.</span>` : ""}
      </div>`;
  }

  function paintReady() {
    const moments = Array.isArray(analysis.criticalMoments) ? analysis.criticalMoments : [];
    const views = moments.map((moment) => (renderBoard ? momentAt(game, positions, moment?.ply) : null));
    root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          ${regenerateHtml()}
          ${message ? `<p role="alert">${escapeHtml(message)}</p>` : ""}
          ${coachReadyHtml(analysis, escapeHtml, views)}
        </div>`;
    root.querySelector("[data-coach=again]")?.addEventListener("click", () => {
      void regenerate();
    });
    if (!views.some(Boolean)) return;
    root.querySelectorAll("[data-coach-board]").forEach((el) => {
      const view = views[Number(el.dataset.coachBoard)];
      renderBoard(el, view.fen, null, orientationOf(game), view.marks);
    });
    root.querySelectorAll("[data-coach-ply]").forEach((el) => {
      el.addEventListener("click", () => openPly(Number(el.dataset.coachPly)));
    });
  }

  function paint() {
    if (!root) return;
    if (blocked || status === "hidden") {
      root.innerHTML = "";
      return;
    }
    if (status === "ready" && analysis) {
      paintReady();
      return;
    }
    if (!apiUrl) {
      root.innerHTML = "";
      return;
    }
    if (status === "needs-engine") {
      root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          <p class="coach-muted">${escapeHtml(engineMessage)}</p>
        </div>`;
      return;
    }
    if (status === "generating") {
      root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          <p class="coach-disclaimer">${escapeHtml(AI_DISCLAIMER)}</p>
          <p>Gerando a análise. Isso pode levar alguns minutos.</p>
          <button type="button" class="primary" data-coach="request" disabled>Gerando…</button>
        </div>`;
      return;
    }
    if (status === "failed") {
      root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          <p class="coach-disclaimer">${escapeHtml(AI_DISCLAIMER)}</p>
          <p role="alert">${escapeHtml(message || genericMessage)}</p>
          <button type="button" class="primary" data-coach="request">Tentar de novo</button>
        </div>`;
      bind();
      return;
    }
    if (status === "idle") {
      root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          <p class="coach-disclaimer">${escapeHtml(AI_DISCLAIMER)}</p>
          <p>Peça um texto sobre esta partida, apoiado na análise do motor.</p>
          <button type="button" class="primary" data-coach="request">Pedir análise do treinador</button>
        </div>`;
      bind();
    }
  }

  function bind() {
    const button = root?.querySelector("[data-coach=request]");
    if (!button || button.disabled) return;
    button.addEventListener("click", () => {
      void request();
    });
  }

  async function request() {
    if (!coach || status === "generating" || inflight.has(fingerprint)) return;
    const key = fingerprint;
    const id = mountId;
    status = "generating";
    paint();
    const pending = coach.requestAnalysis(key);
    inflight.set(key, pending);
    const result = await pending;
    inflight.delete(key);
    // Outra partida foi aberta durante a espera: este resultado não é dela.
    if (id !== mountId) return;
    if (!result?.ok) {
      if (result?.code === "allowlist" || result?.status === 403) {
        blocked = true;
        status = "hidden";
        paint();
        return;
      }
      status = "failed";
      message = result?.message || genericMessage;
      paint();
      return;
    }
    status = "ready";
    analysis = result.analysis;
    message = "";
    paint();
  }

  /** Troca a análise pronta por uma nova. Se falhar, a atual continua na tela e na conta. */
  async function regenerate() {
    if (!coach || status !== "ready" || inflight.has(fingerprint)) return;
    if (!confirmRegenerate()) return;
    const key = fingerprint;
    const id = mountId;
    const pending = coach.requestAnalysis(key, { regenerate: true });
    inflight.set(key, pending);
    regenerating = true;
    message = "";
    paint();
    const result = await pending;
    inflight.delete(key);
    if (id !== mountId) return;
    finishRegenerate(result);
  }

  function finishRegenerate(result) {
    regenerating = false;
    if (result?.ok && result.analysis) {
      analysis = result.analysis;
      message = "";
    } else {
      blocked = blocked || result?.code === "allowlist";
      message = result?.message || genericMessage;
    }
    paint();
  }

  async function mount(el, nextGame, nextPlyCount, nextPositions = []) {
    plyCount = nextPlyCount;
    regenerating = false;
    const id = ++mountId;
    root = el;
    game = nextGame;
    positions = nextPositions;
    fingerprint = asText(game?.fingerprint).trim();
    analysis = null;
    message = "";
    if (!root || !fingerprint || !coach) {
      status = "hidden";
      paint();
      return;
    }
    const running = inflight.get(fingerprint);
    if (running) {
      const saved = await coach.getAnalysis(fingerprint);
      if (id !== mountId) return;
      if (saved?.ok && saved.analysis) {
        // Regeração em curso: mostra a atual enquanto espera a nova.
        status = "ready";
        analysis = saved.analysis;
        regenerating = true;
        paint();
        const renewed = await running;
        if (id === mountId) finishRegenerate(renewed);
        return;
      }
      status = "generating";
      paint();
      const result = await running;
      if (id !== mountId) return;
      if (result?.ok) {
        status = "ready";
        analysis = result.analysis;
      } else if (result?.code === "allowlist" || result?.status === 403) {
        blocked = true;
        status = "hidden";
      } else {
        status = "failed";
        message = result?.message || genericMessage;
      }
      paint();
      return;
    }
    const loaded = await coach.getAnalysis(fingerprint);
    if (id !== mountId) return;
    if (loaded?.ok && loaded.analysis) {
      status = "ready";
      analysis = loaded.analysis;
      paint();
      return;
    }
    if (!apiUrl || blocked) {
      status = "hidden";
      paint();
      return;
    }
    if (!isEngineComplete(game?.engine, plyCount)) {
      status = "needs-engine";
      paint();
      return;
    }
    status = "idle";
    paint();
  }

  function sync(nextGame, nextPlyCount, nextPositions = positions) {
    if (!root || status !== "needs-engine") return;
    if (!isEngineComplete(nextGame?.engine, nextPlyCount)) return;
    void mount(root, nextGame, nextPlyCount, nextPositions);
  }

  return { mount, sync, request, regenerate };
}

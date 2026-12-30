export const AI_DISCLAIMER = "Este texto foi gerado por inteligência artificial e pode conter erros.";

export const ANALYSIS_SECTIONS = [
  { key: "summary", title: "Resumo da partida" },
  { key: "opening", title: "Abertura e princípios" },
  { key: "plans", title: "Planos estratégicos" },
  { key: "tactics", title: "Temas táticos" },
  { key: "critical", title: "Momentos críticos" },
  { key: "phases", title: "Evolução por fases" },
  { key: "evaluation", title: "Avaliação de brancas e pretas" },
  { key: "lessons", title: "Aprendizados" },
  { key: "studyPlan", title: "Plano de estudo" },
];

function asText(value) {
  return value == null ? "" : String(value);
}

function formatText(value, escapeHtml) {
  return escapeHtml(asText(value)).replace(/\n/g, "<br>");
}

function listHtml(items, escapeHtml) {
  const list = Array.isArray(items) ? items.map(asText).filter(Boolean) : [];
  if (!list.length) return "";
  return `<ul>${list.map((item) => `<li>${formatText(item, escapeHtml)}</li>`).join("")}</ul>`;
}

function momentsHtml(moments, escapeHtml) {
  const list = Array.isArray(moments) ? moments : [];
  if (!list.length) return "";
  return `<ul>${list
    .map((moment) => {
      const ply = asText(moment?.ply);
      const played = asText(moment?.played);
      const note = asText(moment?.note);
      const label = [ply ? `Lance ${ply}` : "", played].filter(Boolean).join(" · ");
      return `<li><strong>${formatText(label, escapeHtml)}</strong>${note ? ` — ${formatText(note, escapeHtml)}` : ""}</li>`;
    })
    .join("")}</ul>`;
}

export function coachReadyHtml(analysis, escapeHtml) {
  const body = analysis?.analysis && typeof analysis.analysis === "object" ? analysis.analysis : {};
  const sections = ANALYSIS_SECTIONS.map((section) => {
    const text = formatText(body[section.key], escapeHtml);
    if (!text) return "";
    return `<section class="coach-section"><h4>${escapeHtml(section.title)}</h4><p>${text}</p></section>`;
  }).join("");
  const themes = listHtml(analysis?.tacticalThemes, escapeHtml);
  const moments = momentsHtml(analysis?.criticalMoments, escapeHtml);
  const concepts = listHtml(analysis?.studyConcepts, escapeHtml);
  return `
    <p class="coach-disclaimer">${escapeHtml(AI_DISCLAIMER)}</p>
    ${sections}
    ${themes ? `<section class="coach-section"><h4>Temas táticos</h4>${themes}</section>` : ""}
    ${moments ? `<section class="coach-section"><h4>Momentos (lances)</h4>${moments}</section>` : ""}
    ${concepts ? `<section class="coach-section"><h4>Conceitos para estudar</h4>${concepts}</section>` : ""}`;
}

export function createCoachPanel(deps = {}) {
  const coach = deps.coach;
  const escapeHtml = typeof deps.escapeHtml === "function" ? deps.escapeHtml : (value) => String(value);
  const apiUrl = asText(deps.apiUrl).trim();
  const isEngineComplete =
    typeof deps.isEngineComplete === "function" ? deps.isEngineComplete : () => false;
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

  function paint() {
    if (!root) return;
    if (blocked || status === "hidden") {
      root.innerHTML = "";
      return;
    }
    if (status === "ready" && analysis) {
      root.innerHTML = `
        <div class="coach-box">
          <h3>Treinador</h3>
          ${coachReadyHtml(analysis, escapeHtml)}
        </div>`;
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
    status = "generating";
    paint();
    const pending = coach.requestAnalysis(fingerprint);
    inflight.set(fingerprint, pending);
    const result = await pending;
    inflight.delete(fingerprint);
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

  async function mount(el, game, plyCount) {
    root = el;
    fingerprint = asText(game?.fingerprint).trim();
    analysis = null;
    message = "";
    if (!root || !fingerprint || !coach) {
      status = "hidden";
      paint();
      return;
    }
    if (inflight.has(fingerprint)) {
      status = "generating";
      paint();
      const result = await inflight.get(fingerprint);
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

  function sync(game, plyCount) {
    if (!root || status !== "needs-engine") return;
    if (!isEngineComplete(game?.engine, plyCount)) return;
    void mount(root, game, plyCount);
  }

  return { mount, sync, request };
}

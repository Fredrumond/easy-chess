import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml } from "../js/util.js";
import {
  COACH_MESSAGES,
  createCoach,
  isGameEngineComplete,
  mapCoachHttpError,
} from "../js/coach.js";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { momentView } from "../js/coach-moments.js";
import { buildPositions } from "../js/game.js";
import { AI_DISCLAIMER, coachReadyHtml, createCoachPanel } from "../js/coach-panel.js";

vm.runInThisContext(readFileSync(new URL("../vendor/chess.min.js", import.meta.url), "utf8"));

const FINGERPRINT = "fp-coach";
const PGN = "1. e4 e5 *";
const TOKEN = "access-token-test";

function completeEngine() {
  return {
    0: { depth: 14, best: "e4" },
    1: { depth: 14, klass: "melhor" },
    2: { depth: 14, klass: "melhor" },
  };
}

function fakeRoot() {
  const root = {
    innerHTML: "",
    querySelector(selector) {
      if (selector !== "[data-coach=request]") return null;
      if (!root.innerHTML.includes("data-coach=\"request\"")) return null;
      const disabled = /data-coach="request"[^>]*disabled/.test(root.innerHTML);
      return {
        disabled,
        addEventListener(_type, fn) {
          root.click = fn;
        },
      };
    },
  };
  return root;
}

describe("isGameEngineComplete", () => {
  it("incompleto sem klass; completo com todas as plies", () => {
    assert.equal(isGameEngineComplete(completeEngine(), 3), true);
    assert.equal(isGameEngineComplete({ 0: { depth: 14 } }, 3), false);
  });
});

describe("createCoach", () => {
  it("URL vazia é indisponível e não faz fetch", async () => {
    let calls = 0;
    const coach = createCoach({
      apiUrl: "",
      getCoachAnalysis: async () => ({ ok: true, analysis: null }),
      getAccessToken: async () => TOKEN,
      fetchFn: async () => {
        calls += 1;
        throw new Error("não deveria");
      },
    });
    const result = await coach.requestAnalysis(FINGERPRINT);
    assert.equal(coach.isConfigured(), false);
    assert.equal(result.ok, false);
    assert.equal(result.message, COACH_MESSAGES.unavailable);
    assert.equal(calls, 0);
  });

  it("POST 200 devolve análise; 403/402/422/rede têm mensagens distintas sem PGN", async () => {
    const cases = [
      { status: 403, code: "allowlist", message: COACH_MESSAGES.allowlist },
      { status: 402, code: "cap", message: COACH_MESSAGES.cap },
      { status: 422, code: "validation", message: COACH_MESSAGES.validation },
    ];
    for (const item of cases) {
      const coach = createCoach({
        apiUrl: "http://localhost:8787",
        getAccessToken: async () => TOKEN,
        fetchFn: async () => ({
          ok: false,
          status: item.status,
          async json() {
            return { message: `eco ${PGN}` };
          },
        }),
      });
      const result = await coach.requestAnalysis(FINGERPRINT);
      assert.equal(result.ok, false);
      assert.equal(result.code, item.code);
      assert.equal(result.message, item.message);
      assert.equal(result.message.includes(PGN), false);
    }
    const network = createCoach({
      apiUrl: "http://localhost:8787",
      getAccessToken: async () => TOKEN,
      fetchFn: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const failed = await network.requestAnalysis(FINGERPRINT);
    assert.equal(failed.message, COACH_MESSAGES.network);
    assert.equal(failed.message.includes(PGN), false);
  });

  it("getAnalysis com linha não chama POST", async () => {
    let posts = 0;
    const coach = createCoach({
      apiUrl: "http://localhost:8787",
      getCoachAnalysis: async () => ({
        ok: true,
        analysis: { analysis: { summary: "pronta" }, tacticalThemes: [] },
      }),
      getAccessToken: async () => TOKEN,
      fetchFn: async () => {
        posts += 1;
        return { ok: true, status: 200, async json() { return { reused: false }; } };
      },
    });
    const got = await coach.getAnalysis(FINGERPRINT);
    assert.equal(got.ok, true);
    assert.equal(got.analysis.analysis.summary, "pronta");
    assert.equal(posts, 0);
  });
});

describe("painel do treinador", () => {
  it("motor incompleto não chama requestAnalysis", async () => {
    let requested = 0;
    const root = fakeRoot();
    const panel = createCoachPanel({
      apiUrl: "http://localhost:8787",
      escapeHtml,
      isEngineComplete: isGameEngineComplete,
      messages: COACH_MESSAGES,
      coach: {
        async getAnalysis() {
          return { ok: true, analysis: null };
        },
        async requestAnalysis() {
          requested += 1;
          return { ok: true, analysis: {} };
        },
      },
    });
    await panel.mount(root, { fingerprint: FINGERPRINT, engine: { 0: { depth: 14 } } }, 3);
    assert.match(root.innerHTML, /motor/i);
    assert.equal(root.innerHTML.includes("data-coach=\"request\""), false);
    assert.equal(requested, 0);
  });

  it("URL vazia não pede POST e some o botão se não houver linha", async () => {
    let posts = 0;
    const root = fakeRoot();
    const panel = createCoachPanel({
      apiUrl: "",
      escapeHtml,
      isEngineComplete: isGameEngineComplete,
      messages: COACH_MESSAGES,
      coach: {
        async getAnalysis() {
          return { ok: true, analysis: null };
        },
        async requestAnalysis() {
          posts += 1;
          return { ok: true };
        },
      },
    });
    await panel.mount(root, { fingerprint: FINGERPRINT, engine: completeEngine() }, 3);
    assert.equal(root.innerHTML, "");
    assert.equal(posts, 0);
  });

  it("linha já gravada mostra pronta sem POST", async () => {
    let posts = 0;
    const root = fakeRoot();
    const panel = createCoachPanel({
      apiUrl: "http://localhost:8787",
      escapeHtml,
      isEngineComplete: isGameEngineComplete,
      messages: COACH_MESSAGES,
      coach: {
        async getAnalysis() {
          return {
            ok: true,
            analysis: { analysis: { summary: "já salva" }, tacticalThemes: [], criticalMoments: [], studyConcepts: [] },
          };
        },
        async requestAnalysis() {
          posts += 1;
          return { ok: true };
        },
      },
    });
    await panel.mount(root, { fingerprint: FINGERPRINT, engine: completeEngine() }, 3);
    assert.match(root.innerHTML, /já salva/);
    assert.match(root.innerHTML, new RegExp(AI_DISCLAIMER));
    assert.equal(posts, 0);
  });
});

describe("HTML do treinador", () => {
  it("escapa script no texto do modelo", () => {
    const html = coachReadyHtml(
      {
        analysis: { summary: "<script>alert(1)</script>" },
        tacticalThemes: ["<img src=x>"],
        criticalMoments: [{ ply: 1, played: "e4", note: "<b>x</b>" }],
        studyConcepts: [],
      },
      escapeHtml
    );
    assert.equal(html.includes("<script>"), false);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /&lt;img src=x&gt;/);
    assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
    assert.match(html, new RegExp(AI_DISCLAIMER));
  });
});

describe("gerar de novo", () => {
  function panelWith(result, extra = {}) {
    const calls = [];
    const root = fakeRoot();
    const panel = createCoachPanel({
      apiUrl: "http://localhost:8787",
      escapeHtml,
      isEngineComplete: () => true,
      coach: {
        getAnalysis: async () => ({ ok: true, analysis: { analysis: { summary: "antiga" } } }),
        requestAnalysis: async (key, options) => {
          calls.push({ key, options, during: root.innerHTML });
          return result;
        },
      },
      ...extra,
    });
    return { panel, root, calls };
  }

  it("mostra a nova e pede com regenerate", async () => {
    const { panel, root, calls } = panelWith({ ok: true, analysis: { analysis: { summary: "nova" } } });
    await panel.mount(root, { fingerprint: FINGERPRINT }, 3);
    assert.match(root.innerHTML, /Gerar de novo/);
    const pending = panel.regenerate();
    assert.match(root.innerHTML, /antiga/);
    assert.match(root.innerHTML, /Gerando…/);
    await pending;
    assert.deepEqual(calls[0].options, { regenerate: true });
    assert.match(root.innerHTML, /nova/);
    assert.equal(root.innerHTML.includes("antiga"), false);
  });

  it("falha mantém a atual e avisa; sem confirmação não pede", async () => {
    const failed = panelWith({ ok: false, message: "Falhou aqui." });
    await failed.panel.mount(failed.root, { fingerprint: FINGERPRINT }, 3);
    await failed.panel.regenerate();
    assert.match(failed.root.innerHTML, /antiga/);
    assert.match(failed.root.innerHTML, /Falhou aqui\./);
    const refused = panelWith({ ok: true }, { confirmRegenerate: () => false });
    await refused.panel.mount(refused.root, { fingerprint: FINGERPRINT }, 3);
    await refused.panel.regenerate();
    assert.equal(refused.calls.length, 0);
  });

  it("voltar à partida durante a regeração mostra a atual e depois a nova", async () => {
    let release;
    const { panel, root } = panelWith(null, {
      coach: {
        getAnalysis: async () => ({ ok: true, analysis: { analysis: { summary: "antiga" } } }),
        requestAnalysis: () => new Promise((resolve) => (release = resolve)),
      },
    });
    await panel.mount(root, { fingerprint: "a" }, 3);
    const pending = panel.regenerate();
    await panel.mount(root, { fingerprint: "b" }, 3);
    const back = panel.mount(root, { fingerprint: "a" }, 3);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.match(root.innerHTML, /antiga/);
    assert.match(root.innerHTML, /Gerando…/);
    release({ ok: true, analysis: { analysis: { summary: "nova" } } });
    await Promise.all([pending, back]);
    assert.match(root.innerHTML, /nova/);
  });
});

describe("momentos com diagrama", () => {
  const game = {
    engine: {
      2: { wcp: 25, played: "e5", best: "e5" },
      3: { wcp: -80, played: "Qh5", best: "Nf3" },
      4: { wcp: 500, played: "Ke7", best: "Nc6" },
    },
  };
  const positions = buildPositions("1. e4 e5 2. Qh5 Ke7 *");

  it("mostra a posição antes do lance, com jogado e melhor marcados", () => {
    const view = momentView(game, positions, 4);
    assert.equal(view.label, "2... Re7");
    assert.equal(view.fen, positions[3].fen);
    assert.deepEqual(view.marks, { bad: { from: "e8", to: "e7" }, good: { from: "b8", to: "c6" } });
    assert.equal(view.gradeLabel, "Erro grave");
    assert.equal(momentView(game, positions, 9), null);
  });

  it("texto novo mostra título, melhor e lição; o antigo fica recolhido", () => {
    const moment = { ply: 4, played: "Re7", title: "Rei no caminho", what: "O rei saiu.", better: "Cc6 defende.", lesson: "Olhe os xeques." };
    const views = [momentView(game, positions, 4)];
    const html = coachReadyHtml(
      { analysis: { version: 2, headline: "Rei exposto", summary: "Curto", lessons: ["Uma", "Duas"] }, criticalMoments: [moment] },
      escapeHtml,
      views
    );
    assert.match(html, /data-coach-board="0"/);
    assert.match(html, /2\.\.\. Re7/);
    assert.match(html, /Melhor: Cc6/);
    assert.match(html, /<li>Uma<\/li><li>Duas<\/li>/);
    assert.equal(html.includes("<details"), false);
    const old = coachReadyHtml(
      { analysis: { summary: "Resumo", phases: "Longo" }, criticalMoments: [{ ply: 4, played: "Re7", note: "nota" }] },
      escapeHtml,
      views
    );
    assert.match(old, /<details[\s\S]*Longo/);
    assert.equal(old.includes("Lance 4"), false);
  });

  it("resultado que chega depois de abrir outra partida não aparece nela", async () => {
    const root = fakeRoot();
    let release;
    const panel = createCoachPanel({
      apiUrl: "http://localhost:8787",
      escapeHtml,
      isEngineComplete: () => true,
      coach: {
        getAnalysis: async () => ({ ok: true, analysis: null }),
        requestAnalysis: () => new Promise((resolve) => (release = resolve)),
      },
    });
    await panel.mount(root, { fingerprint: "a" }, 3);
    const pending = panel.request();
    await panel.mount(root, { fingerprint: "b" }, 3);
    release({ ok: true, analysis: { analysis: { summary: "da partida a" } } });
    await pending;
    assert.equal(root.innerHTML.includes("da partida a"), false);
  });
});

describe("mapCoachHttpError", () => {
  it("mapeia status sem ecoar PGN", () => {
    assert.equal(mapCoachHttpError(403).message, COACH_MESSAGES.allowlist);
    assert.equal(mapCoachHttpError(402).message, COACH_MESSAGES.cap);
    assert.equal(mapCoachHttpError(422).message, COACH_MESSAGES.validation);
    assert.equal(mapCoachHttpError(0, new TypeError("Failed to fetch")).message, COACH_MESSAGES.network);
    assert.equal(JSON.stringify(COACH_MESSAGES).includes(PGN), false);
  });
});

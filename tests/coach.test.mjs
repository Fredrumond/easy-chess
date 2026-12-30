import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml } from "../js/util.js";
import {
  COACH_MESSAGES,
  createCoach,
  isGameEngineComplete,
  mapCoachHttpError,
} from "../js/coach.js";
import { AI_DISCLAIMER, coachReadyHtml, createCoachPanel } from "../js/coach-panel.js";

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

describe("mapCoachHttpError", () => {
  it("mapeia status sem ecoar PGN", () => {
    assert.equal(mapCoachHttpError(403).message, COACH_MESSAGES.allowlist);
    assert.equal(mapCoachHttpError(402).message, COACH_MESSAGES.cap);
    assert.equal(mapCoachHttpError(422).message, COACH_MESSAGES.validation);
    assert.equal(mapCoachHttpError(0, new TypeError("Failed to fetch")).message, COACH_MESSAGES.network);
    assert.equal(JSON.stringify(COACH_MESSAGES).includes(PGN), false);
  });
});

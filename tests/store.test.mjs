import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  attachLocalAnalyses,
  extractLegacyAnalyses,
  loadStore,
  normalizeAccountFields,
  saveStore,
  upsertLocalAnalysis,
} from "../js/store.js";

const STORAGE_KEY = "easy_chess_store_v2";

function installStorage() {
  const data = new Map();
  globalThis.localStorage = {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
  return data;
}

function stored() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

describe("normalizeAccountFields", () => {
  it("preenche fingerprint e accountUserId quando são string", () => {
    const game = normalizeAccountFields({
      id: "1",
      fingerprint: "  abc  ",
      accountUserId: " user-1 ",
      patterns: { 1: "best" },
    });
    assert.equal(game.fingerprint, "abc");
    assert.equal(game.accountUserId, "user-1");
    assert.equal(game.patterns[1], "best");
  });

  it("partidas antigas sem os campos continuam válidas", () => {
    const game = normalizeAccountFields({ id: "1", pgn: "1. e4" });
    assert.equal(Object.hasOwn(game, "fingerprint"), false);
    assert.equal(Object.hasOwn(game, "accountUserId"), false);
    assert.equal(game.pgn, "1. e4");
  });
});

describe("extractLegacyAnalyses", () => {
  it("indexa por fingerprint e ignora item sem fingerprint", () => {
    const map = extractLegacyAnalyses([
      { fingerprint: "fp-1", engine: { 1: { klass: "best" } }, patterns: { 1: "best" }, orientation: "black" },
      { fingerprint: "  ", engine: { 1: { klass: "blunder" } } },
      { pgn: "1. e4", engine: { 1: { klass: "best" } } },
    ]);
    assert.equal(Object.keys(map).length, 1);
    assert.equal(map["fp-1"].orientation, "black");
    assert.equal(map["fp-1"].patterns[1], "best");
    assert.equal(map["fp-1"].engine[1].klass, "best");
  });

  it("não sobrescreve chave já presente em gameAnalyses", () => {
    const map = extractLegacyAnalyses(
      [{ fingerprint: "fp-1", engine: { 1: { klass: "blunder" } }, orientation: "white" }],
      { "fp-1": { engine: { 1: { klass: "best" } }, patterns: {}, orientation: "black" } }
    );
    assert.equal(map["fp-1"].engine[1].klass, "best");
    assert.equal(map["fp-1"].orientation, "black");
  });
});

describe("attachLocalAnalyses", () => {
  it("partida da conta com o mesmo fingerprint recebe engine, patterns e orientation", () => {
    const attached = attachLocalAnalyses(
      [{ id: "a", fingerprint: "fp-1", pgn: "1. e4" }],
      { "fp-1": { engine: { 0: { depth: 12 } }, patterns: { 1: "best" }, orientation: "black" } }
    );
    assert.equal(attached[0].engine[0].depth, 12);
    assert.equal(attached[0].patterns[1], "best");
    assert.equal(attached[0].orientation, "black");
  });

  it("partida sem mapa fica com patterns vazios e orientation nula", () => {
    const attached = attachLocalAnalyses([{ id: "b", fingerprint: "fp-missing", patterns: { 1: "keep" } }], {});
    assert.deepEqual(attached[0].patterns, {});
    assert.equal(attached[0].orientation, null);
    assert.equal(Object.hasOwn(attached[0], "engine"), false);
  });
});

describe("upsertLocalAnalysis", () => {
  it("atualiza só aquele fingerprint", () => {
    const next = upsertLocalAnalysis(
      { "fp-1": { engine: { 1: { klass: "best" } }, patterns: {}, orientation: "white" } },
      "fp-2",
      { engine: { 2: { klass: "inaccuracy" } }, patterns: { 2: "inaccuracy" }, orientation: "black" }
    );
    assert.equal(next["fp-1"].engine[1].klass, "best");
    assert.equal(next["fp-2"].orientation, "black");
    assert.equal(next["fp-2"].patterns[2], "inaccuracy");
  });

  it("fingerprint vazio não entra no mapa", () => {
    const next = upsertLocalAnalysis({}, "  ", { engine: { 1: { klass: "best" } } });
    assert.deepEqual(next, {});
  });
});

describe("loadStore e saveStore", () => {
  beforeEach(() => {
    installStorage();
  });

  it("JSON residual não vira fonte de trabalho; saveStore não apaga o residual", () => {
    const residual = {
      myName: "Ana",
      compareMoveCount: 12,
      compareLockstep: false,
      importAnchor: { t: 123, keys: ["fp-1"], undated: [] },
      lastChessComSyncAt: "2026-12-01T12:00:00.000Z",
      gameAnalyses: { "fp-1": { engine: { 1: { klass: "best" } }, patterns: {}, orientation: "black" } },
      games: [
        { id: "1", fingerprint: "fp-1", pgn: "1. e4 e5", engine: { 1: { klass: "best" } }, patterns: { 1: "best" }, orientation: "black" },
      ],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(residual));
    const store = loadStore();
    assert.deepEqual(store.games, []);
    assert.equal(store.myName, "");
    assert.equal(store.importAnchor, null);
    assert.equal(store.lastChessComSyncAt, null);
    assert.equal(store.compareMoveCount, 10);
    assert.equal(store.compareLockstep, true);
    assert.deepEqual(store.gameAnalyses, {});
    saveStore({
      myName: "Bia",
      compareMoveCount: 8,
      compareLockstep: true,
      importAnchor: null,
      lastChessComSyncAt: null,
      gameAnalyses: {},
    });
    const json = stored();
    assert.equal(json.myName, "Ana");
    assert.equal(json.compareMoveCount, 12);
    assert.equal(json.compareLockstep, false);
    assert.equal(json.importAnchor.t, 123);
    assert.equal(json.lastChessComSyncAt, "2026-12-01T12:00:00.000Z");
    assert.equal(json.gameAnalyses["fp-1"].orientation, "black");
    assert.equal(json.games[0].fingerprint, "fp-1");
  });
});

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

  it("JSON com games cheio não devolve essa lista como trabalho; nick e âncora permanecem", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        myName: "Ana",
        compareMoveCount: 12,
        compareLockstep: false,
        importAnchor: { t: 123, keys: ["fp-1"], undated: [] },
        lastChessComSyncAt: "2026-12-01T12:00:00.000Z",
        games: [
          { id: "1", fingerprint: "fp-1", pgn: "1. e4 e5", engine: { 1: { klass: "best" } }, patterns: { 1: "best" }, orientation: "black" },
        ],
      })
    );
    const store = loadStore();
    assert.deepEqual(store.games, []);
    assert.equal(store.myName, "Ana");
    assert.equal(store.importAnchor.t, 123);
    assert.equal(store.lastChessComSyncAt, "2026-12-01T12:00:00.000Z");
    assert.equal(store.compareMoveCount, 12);
    assert.equal(store.compareLockstep, false);
    const json = stored();
    assert.equal(json.games.length, 1);
    assert.equal(json.games[0].fingerprint, "fp-1");
  });

  it("store antigo sem gameAnalyses usa default vazio e extrai do residual", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        myName: "Bia",
        games: [
          { id: "1", fingerprint: "fp-1", engine: { 1: { klass: "best" } }, patterns: { 1: "best" }, orientation: "black" },
          { id: "2", pgn: "1. d4", engine: { 1: { klass: "blunder" } } },
        ],
      })
    );
    const store = loadStore();
    assert.deepEqual(store.games, []);
    assert.deepEqual(Object.keys(store.gameAnalyses), ["fp-1"]);
    assert.equal(store.gameAnalyses["fp-1"].orientation, "black");
    const attached = attachLocalAnalyses([{ fingerprint: "fp-1" }, { fingerprint: "fp-other" }], store.gameAnalyses);
    assert.equal(attached[0].engine[1].klass, "best");
    assert.deepEqual(attached[1].patterns, {});
    assert.equal(attached[1].orientation, null);
  });

  it("extração na leitura não sobrescreve gameAnalyses já gravado", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        gameAnalyses: { "fp-1": { engine: { 1: { klass: "best" } }, patterns: {}, orientation: "black" } },
        games: [{ fingerprint: "fp-1", engine: { 1: { klass: "blunder" } }, orientation: "white" }],
      })
    );
    const store = loadStore();
    assert.equal(store.gameAnalyses["fp-1"].engine[1].klass, "best");
    assert.equal(store.gameAnalyses["fp-1"].orientation, "black");
  });

  it("saveStore sem games preserva o array residual no JSON", () => {
    const residual = [{ id: "keep", fingerprint: "fp-keep", pgn: "1. e4" }];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ myName: "Ana", games: residual }));
    saveStore({
      myName: "Bia",
      compareMoveCount: 8,
      compareLockstep: true,
      importAnchor: null,
      lastChessComSyncAt: null,
      gameAnalyses: { "fp-1": { patterns: { 1: "best" }, orientation: null } },
    });
    const json = stored();
    assert.equal(json.myName, "Bia");
    assert.equal(json.compareMoveCount, 8);
    assert.equal(json.games[0].id, "keep");
    assert.equal(json.games[0].pgn, "1. e4");
    assert.equal(json.gameAnalyses["fp-1"].patterns[1], "best");
    assert.equal(Object.hasOwn(json, "games"), true);
  });
});

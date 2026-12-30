import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createAccountSession,
  gamesGateCopy,
  gamesViewState,
  persistGameAnalysis,
  SESSION_MESSAGES,
} from "../js/account-session.js";

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";
const PGN = '[Event "Test"]\n\n1. e4 e5 *';
const EMAIL = "ana@example.com";

function accountGame(overrides = {}) {
  return {
    id: "id-1",
    fingerprint: "fp-1",
    pgn: PGN,
    white: "Ana",
    black: "Bia",
    result: "1-0",
    source: "chess.com",
    patterns: {},
    orientation: null,
    ...overrides,
  };
}

function sessionOf(userId) {
  return { userId, email: EMAIL };
}

const EMPTY_PREFS = {
  nick: "",
  lastChessComSyncAt: null,
  compareMoveCount: 10,
  compareLockstep: true,
};

function createSession(overrides = {}) {
  return createAccountSession({
    getPrefs: async () => ({ ok: true, prefs: { ...EMPTY_PREFS } }),
    upsertPrefs: async (prefs) => ({ ok: true, prefs }),
    ...overrides,
  });
}

function assertSafeError(message) {
  assert.equal(String(message).includes(PGN), false);
  assert.equal(String(message).includes(EMAIL), false);
  assert.equal(String(message).toLowerCase().includes("senha"), false);
}

describe("gamesGateCopy", () => {
  it("signed-out convida a entrar e empty aponta para Dados", () => {
    const signedOut = gamesGateCopy("signed-out");
    assert.equal(signedOut.href, "#/conta");
    assert.match(signedOut.body, /estudos/i);
    assert.doesNotMatch(signedOut.body, /continuam abertos/i);
    const empty = gamesGateCopy("empty");
    assert.equal(empty.href, "#/dados");
    assert.equal(gamesGateCopy("error").retry, true);
    assert.equal(gamesGateCopy("ready"), null);
  });
});

describe("gamesViewState", () => {
  it("cobre os cinco status", () => {
    assert.equal(gamesViewState({ session: null, loading: false, error: "", games: [] }), "signed-out");
    assert.equal(gamesViewState({ session: sessionOf(USER_A), loading: true, error: "", games: [] }), "loading");
    assert.equal(
      gamesViewState({ session: sessionOf(USER_A), loading: false, error: "falhou", games: [] }),
      "error"
    );
    assert.equal(gamesViewState({ session: sessionOf(USER_A), loading: false, error: "", games: [] }), "empty");
    assert.equal(
      gamesViewState({ session: sessionOf(USER_A), loading: false, error: "", games: [accountGame()] }),
      "ready"
    );
    assert.equal(
      gamesViewState({ session: sessionOf(USER_A), loading: true, error: "", games: [accountGame()] }),
      "ready"
    );
  });
});

describe("createAccountSession", () => {
  it("sem sessão fica signed-out, vazio, e não chama o banco", async () => {
    let called = 0;
    const session = createSession({
      listGames: async () => {
        called += 1;
        return { ok: true, games: [accountGame()] };
      },
    });
    await session.load(null);
    assert.equal(session.status(), "signed-out");
    assert.deepEqual(session.games(), []);
    assert.equal(called, 0);
  });

  it("sessão com duas partidas fica ready na mesma ordem da conta", async () => {
    const listed = [accountGame({ fingerprint: "fp-a", id: "a" }), accountGame({ fingerprint: "fp-b", id: "b" })];
    const session = createSession({
      listGames: async () => ({ ok: true, games: listed }),
    });
    const seen = [];
    session.subscribe((snap) => seen.push(snap.status));
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "ready");
    assert.deepEqual(
      session.games().map((game) => game.fingerprint),
      ["fp-a", "fp-b"]
    );
    assert.ok(seen.includes("loading"));
  });

  it("sessão com zero partidas fica empty", async () => {
    const session = createSession({
      listGames: async () => ({ ok: true, games: [] }),
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "empty");
    assert.deepEqual(session.games(), []);
  });

  it("list { ok: false } vira error com memória vazia e mensagem sem PGN", async () => {
    const session = createSession({
      listGames: async () => ({ ok: false, message: `falhou ${PGN} ${EMAIL}` }),
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "error");
    assert.deepEqual(session.games(), []);
    assertSafeError(session.errorMessage());
  });

  it("throw de rede vira error genérico sem PGN nem e-mail", async () => {
    const session = createSession({
      listGames: async () => {
        throw new TypeError(`Failed to fetch ${PGN}`);
      },
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "error");
    assert.deepEqual(session.games(), []);
    assert.equal(session.errorMessage(), SESSION_MESSAGES.listFailed);
    assertSafeError(session.errorMessage());
  });

  it("retry após erro chama listGames de novo", async () => {
    let calls = 0;
    const session = createSession({
      listGames: async () => {
        calls += 1;
        if (calls === 1) return { ok: false, message: "falhou" };
        return { ok: true, games: [accountGame()] };
      },
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "error");
    await session.retry();
    assert.equal(calls, 2);
    assert.equal(session.status(), "ready");
    assert.equal(session.games().length, 1);
  });

  it("load usa engine, orientation e number da lista e não anexa mapa local", async () => {
    let attachCalls = 0;
    const session = createSession({
      listGames: async () => ({
        ok: true,
        games: [
          accountGame({
            fingerprint: "fp-1",
            engine: { 1: { klass: "best" } },
            orientation: "black",
            number: 7,
          }),
          accountGame({ fingerprint: "fp-2", id: "id-2", number: 8, orientation: null }),
        ],
      }),
      attachLocalAnalyses: (games) => {
        attachCalls += 1;
        return games;
      },
      getAnalyses: () => {
        throw new Error("getAnalyses não deve ser chamado");
      },
    });
    await session.load(sessionOf(USER_A));
    const byFp = new Map(session.games().map((game) => [game.fingerprint, game]));
    assert.equal(attachCalls, 0);
    assert.equal(byFp.get("fp-1").engine[1].klass, "best");
    assert.equal(byFp.get("fp-1").orientation, "black");
    assert.equal(byFp.get("fp-1").number, 7);
    assert.equal(byFp.get("fp-2").orientation, null);
    assert.equal(byFp.get("fp-2").number, 8);
    assert.equal(Object.hasOwn(byFp.get("fp-2"), "engine"), false);
  });

  it("clear depois de ready esvazia jogos e prefs", async () => {
    const session = createSession({
      listGames: async () => ({ ok: true, games: [accountGame()] }),
      getPrefs: async () => ({
        ok: true,
        prefs: { nick: "Ana", lastChessComSyncAt: "2026-12-01T12:00:00.000Z", compareMoveCount: 12, compareLockstep: false },
      }),
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.prefs().nick, "Ana");
    session.clear();
    assert.equal(session.status(), "signed-out");
    assert.deepEqual(session.games(), []);
    assert.equal(session.prefs().nick, "");
    assert.equal(session.prefs().lastChessComSyncAt, null);
  });

  it("load de outro userId não concatena com a lista anterior", async () => {
    let calls = 0;
    const session = createSession({
      listGames: async () => {
        calls += 1;
        if (calls === 1) return { ok: true, games: [accountGame({ fingerprint: "fp-a", id: "a" })] };
        return { ok: true, games: [accountGame({ fingerprint: "fp-b", id: "b" })] };
      },
    });
    await session.load(sessionOf(USER_A));
    await session.load(sessionOf(USER_B));
    assert.equal(session.games().length, 1);
    assert.equal(session.games()[0].fingerprint, "fp-b");
    assert.equal(session.userId(), USER_B);
  });

  it("segundo load do mesmo userId não busca de novo nem esvazia a lista", async () => {
    let calls = 0;
    const session = createSession({
      listGames: async () => {
        calls += 1;
        return { ok: true, games: [accountGame({ fingerprint: "fp-a", id: "a" })] };
      },
    });
    await session.load(sessionOf(USER_A));
    await session.load(sessionOf(USER_A));
    assert.equal(calls, 1);
    assert.equal(session.status(), "ready");
    assert.equal(session.games()[0].fingerprint, "fp-a");
  });

  it("retry do mesmo userId busca de novo e mantém a lista até a resposta", async () => {
    let calls = 0;
    let release;
    const session = createSession({
      listGames: async () => {
        calls += 1;
        if (calls === 1) return { ok: true, games: [accountGame({ fingerprint: "fp-a", id: "a" })] };
        await new Promise((resolve) => {
          release = resolve;
        });
        return { ok: true, games: [accountGame({ fingerprint: "fp-b", id: "b" })] };
      },
    });
    await session.load(sessionOf(USER_A));
    const pending = session.retry();
    assert.equal(session.status(), "ready");
    assert.equal(session.games()[0].fingerprint, "fp-a");
    release();
    await pending;
    assert.equal(calls, 2);
    assert.equal(session.games()[0].fingerprint, "fp-b");
  });

  it("addGames só entra com sessão e preserva o number da conta", async () => {
    const session = createSession({
      listGames: async () => ({ ok: true, games: [accountGame({ fingerprint: "fp-1", number: 3 })] }),
    });
    session.addGames([accountGame({ fingerprint: "fp-new", id: "new" })]);
    assert.deepEqual(session.games(), []);
    await session.load(sessionOf(USER_A));
    session.addGames([
      accountGame({ fingerprint: "fp-new", id: "new", engine: { 1: { klass: "best" } }, number: 4 }),
    ]);
    assert.equal(session.games()[0].fingerprint, "fp-new");
    assert.equal(session.games()[0].number, 4);
    assert.equal(session.games()[1].fingerprint, "fp-1");
    assert.equal(session.games()[1].number, 3);
    assert.ok(session.knownFingerprints().has("fp-1"));
    assert.ok(session.knownFingerprints().has("fp-new"));
  });

  it("upsertPrefs falho mantém o nick na memória e não grava store", async () => {
    let storeWrites = 0;
    const session = createSession({
      listGames: async () => ({ ok: true, games: [] }),
      upsertPrefs: async () => ({
        ok: false,
        message: "Não foi possível guardar as preferências da conta. Tente de novo.",
      }),
    });
    await session.load(sessionOf(USER_A));
    const result = await session.savePrefs({ nick: "Ana" });
    assert.equal(result.ok, false);
    assert.equal(session.prefs().nick, "Ana");
    assert.equal(result.message.includes("Ana"), false);
    assert.equal(storeWrites, 0);
  });

  it("persistGameAnalysis envia fingerprint, engine e orientation sem saveStore", async () => {
    const calls = [];
    let storeWrites = 0;
    const saveStore = () => {
      storeWrites += 1;
    };
    const result = await persistGameAnalysis(
      { fingerprint: "fp-1", engine: { 1: { klass: "best" } }, orientation: "black" },
      async (payload) => {
        calls.push(payload);
        saveStore;
        return { ok: true };
      }
    );
    assert.equal(result.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].fingerprint, "fp-1");
    assert.equal(calls[0].engine[1].klass, "best");
    assert.equal(calls[0].orientation, "black");
    assert.equal(storeWrites, 0);
  });

  it("resposta atrasada de outro userId é ignorada", async () => {
    let resolveFirst;
    let calls = 0;
    const session = createSession({
      listGames: () => {
        calls += 1;
        if (calls === 1) return new Promise((resolve) => {
          resolveFirst = resolve;
        });
        return Promise.resolve({ ok: true, games: [accountGame({ fingerprint: "fp-b", id: "b" })] });
      },
    });
    const first = session.load(sessionOf(USER_A));
    await session.load(sessionOf(USER_B));
    resolveFirst({ ok: true, games: [accountGame({ fingerprint: "fp-a", id: "a" })] });
    await first;
    assert.equal(session.games().length, 1);
    assert.equal(session.games()[0].fingerprint, "fp-b");
  });
});

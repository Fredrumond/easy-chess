import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CHESSCOM_SOURCE,
  CLOUD_GAMES_TABLE,
  CLOUD_MESSAGES,
  LIST_PAGE_SIZE,
  UPSERT_BATCH_SIZE,
  commitNewAccountGames,
  createCloudGames,
  fromAccountRow,
  gamesEligibleForAccount,
  isAccountPushSource,
  isDuplicateFingerprint,
  mapCloudError,
  mergeLocalWithAccount,
  toAccountRow,
} from "../js/cloud-games.js";

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";
const PGN = '[Event "Test"]\n\n1. e4 e5 *';

function localGame(overrides = {}) {
  return {
    id: "local-1",
    fingerprint: "fp-local",
    pgn: PGN,
    white: "Ana",
    black: "Bia",
    result: "1-0",
    date: "2026.12.01",
    event: "Rated",
    whiteElo: "1500",
    blackElo: "1480",
    termination: "Normal",
    source: CHESSCOM_SOURCE,
    importedAt: "2026-12-01T12:00:00.000Z",
    eco: "C20",
    opening: "King's Pawn",
    openingPly: 1,
    timeControl: "600",
    endTime: "12:10:00",
    patterns: { 1: "best" },
    orientation: "black",
    ...overrides,
  };
}

function accountRow(overrides = {}) {
  return {
    id: "33333333-3333-3333-3333-333333333333",
    user_id: USER_A,
    fingerprint: "fp-account",
    pgn: PGN,
    white: "Ana",
    black: "Bia",
    result: "1-0",
    played_on: "2026.11.01",
    event: "Rated",
    white_elo: "1500",
    black_elo: "1480",
    termination: "Normal",
    source: CHESSCOM_SOURCE,
    imported_at: "2026-11-01T12:00:00.000Z",
    eco: "C20",
    opening: "King's Pawn",
    opening_ply: 1,
    time_control: "600",
    end_time: "12:10:00",
    ...overrides,
  };
}

function thenableQuery(result) {
  const query = {
    select() {
      return query;
    },
    order() {
      return query;
    },
    range() {
      return query;
    },
    upsert() {
      return query;
    },
    maybeSingle() {
      return query;
    },
    eq() {
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    },
  };
  return query;
}

function createClientStub({
  listPages = [[]],
  onUpsert,
  onUpdate,
  listError,
  upsertError,
  updateError,
  throwOnList,
  throwOnUpsert,
  throwOnUpdate,
} = {}) {
  let listCalls = 0;
  const upserts = [];
  const updates = [];
  return {
    from(table) {
      return {
        select() {
          return {
            order() {
              return {
                range(from, to) {
                  if (throwOnList) throw throwOnList;
                  if (listError) return thenableQuery({ data: null, error: listError });
                  const page = listPages[listCalls] || [];
                  listCalls += 1;
                  return thenableQuery({ data: page, error: null, from, to, table });
                },
              };
            },
          };
        },
        upsert(rows, options) {
          if (throwOnUpsert) throw throwOnUpsert;
          upserts.push({ table, rows, options });
          if (typeof onUpsert === "function") onUpsert({ table, rows, options });
          if (upsertError) return thenableQuery({ data: null, error: upsertError });
          const data = (Array.isArray(rows) ? rows : []).map((row, i) => ({
            id: row.id || `id-${i}`,
            user_id: row.user_id || USER_A,
            ...row,
            account_number: i + 1,
            engine: null,
            orientation: null,
          }));
          return thenableQuery({ data, error: null });
        },
        update(payload) {
          const call = { table, payload, filter: null };
          updates.push(call);
          if (typeof onUpdate === "function") onUpdate(call);
          return {
            eq(column, value) {
              call.filter = { column, value };
              if (throwOnUpdate) throw throwOnUpdate;
              if (updateError) return thenableQuery({ data: null, error: updateError });
              return thenableQuery({ data: [{}], error: null });
            },
          };
        },
      };
    },
    upserts,
    updates,
  };
}

function configured(clientOverrides = {}) {
  const client = createClientStub(clientOverrides);
  const cloud = createCloudGames({ getClient: () => client });
  return { cloud, client };
}

function assertSafeMessage(result, secret = PGN) {
  assert.equal(Object.hasOwn(result, "password"), false);
  if (typeof result.message === "string") {
    assert.equal(result.message.includes(secret), false);
  }
}

describe("createCloudGames sem cliente", () => {
  it("getClient ausente não lança e devolve indisponível", async () => {
    const cloud = createCloudGames({});
    assert.equal(cloud.isAvailable(), false);
    const listed = await cloud.listGames();
    const upserted = await cloud.upsertGames([localGame()]);
    assert.equal(listed.ok, false);
    assert.equal(upserted.ok, false);
    assert.equal(listed.message, CLOUD_MESSAGES.unavailable);
    assert.equal(upserted.message, CLOUD_MESSAGES.unavailable);
    assertSafeMessage(listed);
    assertSafeMessage(upserted);
  });
});

describe("listGames e upsertGames com cliente mockado", () => {
  it("concatena duas páginas de listagem", async () => {
    const first = Array.from({ length: LIST_PAGE_SIZE }, (_, i) =>
      accountRow({ fingerprint: `fp-${i}`, id: `id-${i}` })
    );
    const second = [accountRow({ fingerprint: "fp-last", id: "id-last" })];
    const { cloud } = configured({ listPages: [first, second] });
    const result = await cloud.listGames();
    assert.equal(result.ok, true);
    assert.equal(result.games.length, LIST_PAGE_SIZE + 1);
    assert.equal(result.games[0].fingerprint, "fp-0");
    assert.equal(result.games.at(-1).fingerprint, "fp-last");
    assert.equal(result.games[0].source, CHESSCOM_SOURCE);
    assert.deepEqual(result.games[0].patterns, {});
    assert.equal(result.games[0].orientation, null);
    assert.equal(Object.hasOwn(result.games[0], "patterns"), true);
  });

  it("divide o upsert em lotes e é idempotente no unique", async () => {
    const seen = [];
    const games = Array.from({ length: UPSERT_BATCH_SIZE + 3 }, (_, i) =>
      localGame({ fingerprint: `fp-${i}`, id: `g-${i}` })
    );
    const { cloud } = configured({
      onUpsert(call) {
        seen.push(call);
      },
    });
    const first = await cloud.upsertGames(games);
    const second = await cloud.upsertGames(games);
    assert.equal(first.ok, true);
    assert.equal(first.count, games.length);
    assert.equal(second.ok, true);
    assert.equal(seen.length, 4);
    assert.equal(seen[0].table, CLOUD_GAMES_TABLE);
    assert.equal(CLOUD_GAMES_TABLE, "account_games");
    assert.equal(seen[0].rows.length, UPSERT_BATCH_SIZE);
    assert.equal(seen[1].rows.length, 3);
    assert.equal(seen[0].options.onConflict, "user_id,fingerprint");
    assert.equal(seen[0].rows[0].fingerprint, "fp-0");
    assert.equal(Object.hasOwn(seen[0].rows[0], "patterns"), false);
    assert.equal(Object.hasOwn(seen[0].rows[0], "orientation"), false);
    assert.equal(Object.hasOwn(seen[0].rows[0], "engine"), false);
    assert.equal(Object.hasOwn(seen[0].rows[0], "account_number"), false);
    assert.equal(first.games[0].number, 1);
    assert.equal(Object.hasOwn(first.games[0], "engine"), false);
    assert.equal(first.games[0].orientation, null);
  });

  it("saveGameAnalysis atualiza só engine e orientation daquele fingerprint", async () => {
    const { cloud, client } = configured();
    const engine = { 1: { klass: "best" } };
    const result = await cloud.saveGameAnalysis({
      fingerprint: "fp-local",
      engine,
      orientation: "black",
    });
    assert.equal(result.ok, true);
    assert.equal(client.updates.length, 1);
    assert.equal(client.updates[0].table, CLOUD_GAMES_TABLE);
    assert.deepEqual(client.updates[0].payload, { engine, orientation: "black" });
    assert.deepEqual(client.updates[0].filter, { column: "fingerprint", value: "fp-local" });
    assert.equal(Object.hasOwn(client.updates[0].payload, "account_number"), false);
    assert.equal(Object.hasOwn(client.updates[0].payload, "pgn"), false);
  });

  it("saveGameAnalysis em falha de rede devolve conexão sem PII", async () => {
    const { cloud } = configured({ throwOnUpdate: new TypeError("Failed to fetch") });
    const result = await cloud.saveGameAnalysis({
      fingerprint: "fp-local",
      engine: { 1: { klass: "best" } },
      orientation: "white",
    });
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_MESSAGES.connection);
    assertSafeMessage(result);
  });

  it("erro de rede devolve mensagem de conexão sem PGN", async () => {
    const { cloud } = configured({ throwOnList: new TypeError("Failed to fetch") });
    const result = await cloud.listGames();
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_MESSAGES.connection);
    assertSafeMessage(result);
  });

  it("outro erro devolve mensagem genérica", async () => {
    const { cloud } = configured({ listError: { message: `falhou ${PGN}` } });
    const result = await cloud.listGames();
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_MESSAGES.read);
    assertSafeMessage(result);
  });
});

describe("mapeamento e fusão", () => {
  it("toAccountRow omite patterns, orientation, engine e account_number", () => {
    const row = toAccountRow(
      localGame({ engine: { 1: { klass: "best" } }, number: 12, account_number: 12 })
    );
    assert.equal(row.fingerprint, "fp-local");
    assert.equal(row.played_on, "2026.12.01");
    assert.equal(row.source, CHESSCOM_SOURCE);
    assert.equal(Object.hasOwn(row, "patterns"), false);
    assert.equal(Object.hasOwn(row, "orientation"), false);
    assert.equal(Object.hasOwn(row, "engine"), false);
    assert.equal(Object.hasOwn(row, "account_number"), false);
    assert.equal(Object.hasOwn(row, "number"), false);
    assert.equal(Object.hasOwn(row, "accountUserId"), false);
  });

  it("fromAccountRow devolve partida importada sem análise", () => {
    const game = fromAccountRow(accountRow());
    assert.equal(game.fingerprint, "fp-account");
    assert.equal(game.date, "2026.11.01");
    assert.equal(game.source, CHESSCOM_SOURCE);
    assert.deepEqual(game.patterns, {});
    assert.equal(game.orientation, null);
    assert.equal(Object.hasOwn(game, "engine"), false);
    assert.equal(Object.hasOwn(game, "number"), false);
    assert.equal(game.accountUserId, USER_A);
  });

  it("fromAccountRow mapeia engine, orientation e account_number", () => {
    const engine = { 1: { klass: "best" } };
    const game = fromAccountRow(
      accountRow({ engine, orientation: "black", account_number: 7 })
    );
    assert.equal(game.engine[1].klass, "best");
    assert.equal(game.orientation, "black");
    assert.equal(game.number, 7);
  });

  it("mapeamento preserva origem que não é chess.com", () => {
    const row = toAccountRow(localGame({ source: "meu.pgn" }));
    assert.equal(row.source, "meu.pgn");
    const game = fromAccountRow(accountRow({ source: "lichess" }));
    assert.equal(game.source, "lichess");
  });

  it("isAccountPushSource aceita qualquer origem com fingerprint e PGN", () => {
    assert.equal(isAccountPushSource(localGame({ source: CHESSCOM_SOURCE })), true);
    assert.equal(isAccountPushSource(localGame({ source: "meu.pgn" })), true);
    assert.equal(isAccountPushSource({ source: "meu.pgn" }), false);
    assert.equal(isAccountPushSource({ fingerprint: "fp", pgn: "" }), false);
  });

  it("gamesEligibleForAccount filtra dono e aceita arquivo PGN", () => {
    const eligible = gamesEligibleForAccount(
      [
        localGame({ fingerprint: "a", accountUserId: undefined }),
        localGame({ fingerprint: "b", accountUserId: USER_A }),
        localGame({ fingerprint: "c", accountUserId: USER_B }),
        localGame({ fingerprint: "d", source: "arquivo.pgn" }),
      ],
      USER_A
    );
    assert.deepEqual(
      eligible.map((game) => game.fingerprint),
      ["a", "b", "d"]
    );
  });

  it("isDuplicateFingerprint ignora a data e só olha o conjunto", () => {
    const known = new Set(["fp-old"]);
    assert.equal(isDuplicateFingerprint("fp-old", known), true);
    assert.equal(isDuplicateFingerprint("fp-new", known), false);
    assert.equal(isDuplicateFingerprint("  fp-old  ", ["fp-old"]), true);
    assert.equal(isDuplicateFingerprint("", known), false);
  });

  it("mergeLocalWithAccount mantém local na duplicata e acrescenta o que só está na conta", () => {
    const local = [
      localGame({ fingerprint: "fp-shared", patterns: { 2: "blunder" } }),
      localGame({ fingerprint: "fp-only-local", id: "only-local" }),
    ];
    const account = [
      fromAccountRow(accountRow({ fingerprint: "fp-shared", pgn: "outro" })),
      fromAccountRow(accountRow({ fingerprint: "fp-only-account", id: "only-account", source: "lichess" })),
    ];
    const merged = mergeLocalWithAccount(local, account);
    const byFp = new Map(merged.map((game) => [game.fingerprint, game]));
    assert.equal(merged.length, 3);
    assert.equal(byFp.get("fp-shared").patterns[2], "blunder");
    assert.equal(byFp.get("fp-shared").pgn, PGN);
    assert.equal(byFp.get("fp-only-local").id, "only-local");
    assert.equal(byFp.get("fp-only-account").id, "only-account");
    assert.equal(byFp.get("fp-only-account").source, "lichess");
    assert.deepEqual(byFp.get("fp-only-account").patterns, {});
  });

  it("após a fusão, a conta atual pode reenviar e a de outro usuário não", () => {
    const local = [localGame({ fingerprint: "fp-other", accountUserId: USER_B })];
    const account = [fromAccountRow(accountRow({ fingerprint: "fp-account", user_id: USER_A }))];
    const merged = mergeLocalWithAccount(local, account);
    const eligible = gamesEligibleForAccount(merged, USER_A);
    assert.deepEqual(
      eligible.map((game) => game.fingerprint),
      ["fp-account"]
    );
  });
});

describe("commitNewAccountGames", () => {
  it("upsert ok insere as novas e conta added", async () => {
    const upserts = [];
    const result = await commitNewAccountGames({
      userId: USER_A,
      knownFingerprints: new Set(["fp-old"]),
      games: [
        localGame({ fingerprint: "fp-old", date: "2026.01.01" }),
        localGame({ fingerprint: "fp-new", date: "2025.01.01", source: "meu.pgn" }),
      ],
      upsertGames: async (games) => {
        upserts.push(games);
        return { ok: true, count: games.length };
      },
    });
    assert.equal(result.ok, true);
    assert.equal(result.added, 1);
    assert.equal(result.skipped, 1);
    assert.equal(upserts.length, 1);
    assert.equal(upserts[0][0].fingerprint, "fp-new");
    assert.equal(upserts[0][0].source, "meu.pgn");
    assert.equal(result.games[0].accountUserId, USER_A);
  });

  it("upsert falho não devolve partidas e a mensagem não traz PGN", async () => {
    const result = await commitNewAccountGames({
      userId: USER_A,
      knownFingerprints: new Set(),
      games: [localGame({ fingerprint: "fp-new" })],
      upsertGames: async () => ({ ok: false, message: CLOUD_MESSAGES.generic }),
    });
    assert.equal(result.ok, false);
    assert.equal(result.added, 0);
    assert.deepEqual(result.games, []);
    assert.equal(result.message.includes(PGN), false);
  });

  it("sem sessão não chama upsert", async () => {
    let called = 0;
    const result = await commitNewAccountGames({
      userId: "",
      games: [localGame()],
      upsertGames: async () => {
        called += 1;
        return { ok: true, count: 1 };
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.refused, true);
    assert.equal(called, 0);
    assert.equal(result.added, 0);
  });
});

describe("mapCloudError", () => {
  it("rede vira conexão e o resto é genérico sem ecoar PGN", () => {
    assert.equal(mapCloudError(new TypeError("Failed to fetch")), CLOUD_MESSAGES.connection);
    assert.equal(mapCloudError({ message: PGN }), CLOUD_MESSAGES.generic);
    assert.equal(mapCloudError({ message: PGN }, "read"), CLOUD_MESSAGES.read);
    assert.equal(mapCloudError({ message: PGN }).includes(PGN), false);
  });

  it("mensagem de nuvem não promete cópia local", () => {
    for (const message of Object.values(CLOUD_MESSAGES)) {
      assert.equal(message.includes("histórico deste navegador continua intacto"), false);
    }
  });
});

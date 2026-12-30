import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLOUD_PREFS_MESSAGES,
  CLOUD_PREFS_TABLE,
  DEFAULT_PREFS,
  createCloudPrefs,
  fromPrefsRow,
  toPrefsRow,
} from "../js/cloud-prefs.js";

const NICK = "Ana";
const NOTE = "segredo-pessoal";

function thenableQuery(result) {
  const query = {
    select() {
      return query;
    },
    maybeSingle() {
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    },
  };
  return query;
}

function createClientStub({ row = null, getError, upsertError, throwOnGet, throwOnUpsert } = {}) {
  const upserts = [];
  return {
    from(table) {
      return {
        select() {
          return {
            maybeSingle() {
              if (throwOnGet) throw throwOnGet;
              if (getError) return thenableQuery({ data: null, error: getError });
              return thenableQuery({ data: row, error: null, table });
            },
          };
        },
        upsert(payload, options) {
          upserts.push({ table, payload, options });
          if (throwOnUpsert) throw throwOnUpsert;
          if (upsertError) return thenableQuery({ data: null, error: upsertError });
          return thenableQuery({ data: { ...payload }, error: null });
        },
      };
    },
    upserts,
  };
}

function configured(overrides = {}) {
  const client = createClientStub(overrides);
  const cloud = createCloudPrefs({ getClient: () => client });
  return { cloud, client };
}

function assertSafeMessage(result) {
  if (typeof result.message === "string") {
    assert.equal(result.message.includes(NICK), false);
    assert.equal(result.message.includes(NOTE), false);
  }
}

describe("createCloudPrefs sem cliente", () => {
  it("getClient ausente devolve indisponível", async () => {
    const cloud = createCloudPrefs({});
    assert.equal(cloud.isAvailable(), false);
    const got = await cloud.getPrefs();
    const saved = await cloud.upsertPrefs({ nick: NICK });
    assert.equal(got.ok, false);
    assert.equal(saved.ok, false);
    assert.equal(got.message, CLOUD_PREFS_MESSAGES.unavailable);
    assert.equal(saved.message, CLOUD_PREFS_MESSAGES.unavailable);
    assertSafeMessage(got);
    assertSafeMessage(saved);
  });
});

describe("getPrefs e upsertPrefs", () => {
  it("sem linha devolve defaults", async () => {
    const { cloud } = configured({ row: null });
    const result = await cloud.getPrefs();
    assert.equal(result.ok, true);
    assert.deepEqual(result.prefs, {
      nick: "",
      lastChessComSyncAt: null,
      compareMoveCount: 10,
      compareLockstep: true,
    });
    assert.equal(DEFAULT_PREFS.nick, "");
  });

  it("upsertPrefs manda nick e carimbo e não envia user_id", async () => {
    const { cloud, client } = configured();
    const result = await cloud.upsertPrefs({
      nick: `  ${NICK}  `,
      lastChessComSyncAt: "2026-12-30T12:00:00.000Z",
      compareMoveCount: 8,
      compareLockstep: false,
    });
    assert.equal(result.ok, true);
    assert.equal(client.upserts.length, 1);
    assert.equal(client.upserts[0].table, CLOUD_PREFS_TABLE);
    assert.equal(client.upserts[0].payload.nick, NICK);
    assert.equal(client.upserts[0].payload.last_chesscom_sync_at, "2026-12-30T12:00:00.000Z");
    assert.equal(client.upserts[0].payload.compare_move_count, 8);
    assert.equal(client.upserts[0].payload.compare_lockstep, false);
    assert.equal(Object.hasOwn(client.upserts[0].payload, "user_id"), false);
    assert.equal(result.prefs.nick, NICK);
  });

  it("serviço indisponível no upsert devolve ok false com mensagem genérica", async () => {
    const { cloud } = configured({ upsertError: { message: `falhou ${NICK} ${NOTE}` } });
    const result = await cloud.upsertPrefs({ nick: NICK });
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_PREFS_MESSAGES.generic);
    assertSafeMessage(result);
  });

  it("erro de rede na leitura devolve conexão sem PII", async () => {
    const { cloud } = configured({ throwOnGet: new TypeError("Failed to fetch") });
    const result = await cloud.getPrefs();
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_PREFS_MESSAGES.connection);
    assertSafeMessage(result);
  });
});

describe("mapeamento de prefs", () => {
  it("toPrefsRow e fromPrefsRow preservam nick, carimbo e compare", () => {
    const row = toPrefsRow({
      nick: NICK,
      lastChessComSyncAt: "2026-12-30T12:00:00.000Z",
      compareMoveCount: 12,
      compareLockstep: false,
    });
    assert.equal(Object.hasOwn(row, "user_id"), false);
    const prefs = fromPrefsRow(row);
    assert.equal(prefs.nick, NICK);
    assert.equal(prefs.lastChessComSyncAt, "2026-12-30T12:00:00.000Z");
    assert.equal(prefs.compareMoveCount, 12);
    assert.equal(prefs.compareLockstep, false);
  });

  it("fromPrefsRow sem linha usa defaults", () => {
    assert.deepEqual(fromPrefsRow(null), { ...DEFAULT_PREFS });
  });
});

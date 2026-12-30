import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLOUD_COACH_MESSAGES,
  CLOUD_COACH_TABLE,
  createCloudCoach,
  fromCoachRow,
  mapCoachError,
  toCoachRow,
} from "../js/cloud-coach.js";

const USER_A = "11111111-1111-1111-1111-111111111111";
const FINGERPRINT = "fp-coach";
const ANALYSIS_TEXT = "As brancas erraram em Cf3.";
const PGN = '[Event "Test"]\n\n1. e4 e5 *';
const NICK = "Ana";
const EMAIL = "ana@example.com";

function coachPayload(overrides = {}) {
  return {
    fingerprint: FINGERPRINT,
    analysis: { summary: ANALYSIS_TEXT },
    tacticalThemes: ["garfo"],
    criticalMoments: [{ ply: 12, played: "Cf3" }],
    studyConcepts: ["desenvolvimento"],
    model: "deepseek/deepseek-v4.1-flash-1214",
    ...overrides,
  };
}

function coachRow(overrides = {}) {
  return {
    id: "44444444-4444-4444-4444-444444444444",
    user_id: USER_A,
    fingerprint: FINGERPRINT,
    analysis: { summary: ANALYSIS_TEXT },
    tactical_themes: ["garfo"],
    critical_moments: [{ ply: 12, played: "Cf3" }],
    study_concepts: ["desenvolvimento"],
    model: "deepseek/deepseek-v4.1-flash-1214",
    created_at: "2026-12-30T15:00:00.000Z",
    ...overrides,
  };
}

function thenableQuery(result) {
  const query = {
    select() {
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
  row = null,
  getError,
  insertError,
  throwOnGet,
  throwOnInsert,
} = {}) {
  const selects = [];
  const inserts = [];
  return {
    from(table) {
      return {
        select(columns) {
          return {
            eq(column, value) {
              selects.push({ table, columns, column, value });
              return {
                maybeSingle() {
                  if (throwOnGet) throw throwOnGet;
                  if (getError) return thenableQuery({ data: null, error: getError });
                  return thenableQuery({ data: row, error: null });
                },
              };
            },
          };
        },
        insert(payload) {
          inserts.push({ table, payload });
          if (throwOnInsert) throw throwOnInsert;
          if (insertError) return thenableQuery({ data: null, error: insertError });
          return thenableQuery({
            data: {
              id: "55555555-5555-5555-5555-555555555555",
              user_id: USER_A,
              created_at: "2026-12-30T16:00:00.000Z",
              ...payload,
            },
            error: null,
          });
        },
      };
    },
    selects,
    inserts,
  };
}

function configured(overrides = {}) {
  const client = createClientStub(overrides);
  const cloud = createCloudCoach({ getClient: () => client });
  return { cloud, client };
}

function assertSafeMessage(result) {
  if (typeof result.message !== "string") return;
  assert.equal(result.message.includes(ANALYSIS_TEXT), false);
  assert.equal(result.message.includes(PGN), false);
  assert.equal(result.message.includes(NICK), false);
  assert.equal(result.message.includes(EMAIL), false);
  assert.equal(result.message.includes(FINGERPRINT), false);
}

describe("createCloudCoach sem cliente", () => {
  it("getClient ausente devolve indisponível", async () => {
    const cloud = createCloudCoach({});
    assert.equal(cloud.isAvailable(), false);
    const got = await cloud.getCoachAnalysis(FINGERPRINT);
    const saved = await cloud.insertCoachAnalysis(coachPayload());
    assert.equal(got.ok, false);
    assert.equal(saved.ok, false);
    assert.equal(got.message, CLOUD_COACH_MESSAGES.unavailable);
    assert.equal(saved.message, CLOUD_COACH_MESSAGES.unavailable);
    assertSafeMessage(got);
    assertSafeMessage(saved);
  });
});

describe("getCoachAnalysis", () => {
  it("linha ausente devolve analysis null", async () => {
    const { cloud, client } = configured({ row: null });
    const result = await cloud.getCoachAnalysis(FINGERPRINT);
    assert.equal(result.ok, true);
    assert.equal(result.analysis, null);
    assert.equal(client.selects.length, 1);
    assert.equal(client.selects[0].table, CLOUD_COACH_TABLE);
    assert.deepEqual(client.selects[0], {
      table: CLOUD_COACH_TABLE,
      columns: client.selects[0].columns,
      column: "fingerprint",
      value: FINGERPRINT,
    });
  });

  it("linha presente devolve o objeto mapeado", async () => {
    const { cloud } = configured({ row: coachRow() });
    const result = await cloud.getCoachAnalysis(`  ${FINGERPRINT}  `);
    assert.equal(result.ok, true);
    assert.equal(result.analysis.fingerprint, FINGERPRINT);
    assert.equal(result.analysis.analysis.summary, ANALYSIS_TEXT);
    assert.deepEqual(result.analysis.tacticalThemes, ["garfo"]);
    assert.deepEqual(result.analysis.criticalMoments, [{ ply: 12, played: "Cf3" }]);
    assert.deepEqual(result.analysis.studyConcepts, ["desenvolvimento"]);
    assert.equal(result.analysis.model, "deepseek/deepseek-v4.1-flash-1214");
    assert.equal(result.analysis.createdAt, "2026-12-30T15:00:00.000Z");
    assert.equal(Object.hasOwn(result.analysis, "user_id"), false);
    assert.equal(Object.hasOwn(result.analysis, "userId"), false);
  });

  it("mock de select filtra por fingerprint", async () => {
    const { cloud, client } = configured({ row: coachRow() });
    await cloud.getCoachAnalysis(FINGERPRINT);
    assert.equal(client.selects[0].column, "fingerprint");
    assert.equal(client.selects[0].value, FINGERPRINT);
  });

  it("erro de rede devolve conexão sem PII", async () => {
    const { cloud } = configured({ throwOnGet: new TypeError("Failed to fetch") });
    const result = await cloud.getCoachAnalysis(FINGERPRINT);
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_COACH_MESSAGES.connection);
    assertSafeMessage(result);
  });

  it("erro de leitura devolve mensagem genérica sem PII", async () => {
    const { cloud } = configured({
      getError: { message: `falhou ${ANALYSIS_TEXT} ${NICK} ${EMAIL}` },
    });
    const result = await cloud.getCoachAnalysis(FINGERPRINT);
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_COACH_MESSAGES.read);
    assertSafeMessage(result);
  });
});

describe("insertCoachAnalysis", () => {
  it("envia o payload sem user_id e devolve a linha mapeada", async () => {
    const { cloud, client } = configured();
    const result = await cloud.insertCoachAnalysis(coachPayload());
    assert.equal(result.ok, true);
    assert.equal(client.inserts.length, 1);
    assert.equal(client.inserts[0].table, CLOUD_COACH_TABLE);
    const sent = client.inserts[0].payload;
    assert.equal(sent.fingerprint, FINGERPRINT);
    assert.deepEqual(sent.analysis, { summary: ANALYSIS_TEXT });
    assert.deepEqual(sent.tactical_themes, ["garfo"]);
    assert.deepEqual(sent.critical_moments, [{ ply: 12, played: "Cf3" }]);
    assert.deepEqual(sent.study_concepts, ["desenvolvimento"]);
    assert.equal(sent.model, "deepseek/deepseek-v4.1-flash-1214");
    assert.equal(Object.hasOwn(sent, "user_id"), false);
    assert.equal(Object.hasOwn(sent, "userId"), false);
    assert.equal(result.analysis.fingerprint, FINGERPRINT);
    assert.equal(result.analysis.model, "deepseek/deepseek-v4.1-flash-1214");
  });

  it("unique duplicado devolve erro mapeado sem segunda linha", async () => {
    const { cloud, client } = configured({
      insertError: {
        code: "23505",
        message: `duplicate key ${FINGERPRINT} ${ANALYSIS_TEXT}`,
      },
    });
    const result = await cloud.insertCoachAnalysis(coachPayload());
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_COACH_MESSAGES.generic);
    assert.equal(client.inserts.length, 1);
    assertSafeMessage(result);
  });

  it("erro de gravação devolve mensagem genérica sem PII", async () => {
    const { cloud } = configured({
      insertError: { message: `falhou ${PGN} ${NICK}` },
    });
    const result = await cloud.insertCoachAnalysis(coachPayload());
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_COACH_MESSAGES.generic);
    assertSafeMessage(result);
  });

  it("rede no insert devolve conexão sem PII", async () => {
    const { cloud } = configured({ throwOnInsert: new TypeError("Failed to fetch") });
    const result = await cloud.insertCoachAnalysis(coachPayload());
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_COACH_MESSAGES.connection);
    assertSafeMessage(result);
  });
});

describe("mapeamento fromCoachRow e toCoachRow", () => {
  it("fromCoachRow mapeia analysis, temas, momentos, conceitos, model e created_at", () => {
    const mapped = fromCoachRow(coachRow());
    assert.equal(mapped.analysis.summary, ANALYSIS_TEXT);
    assert.deepEqual(mapped.tacticalThemes, ["garfo"]);
    assert.deepEqual(mapped.criticalMoments, [{ ply: 12, played: "Cf3" }]);
    assert.deepEqual(mapped.studyConcepts, ["desenvolvimento"]);
    assert.equal(mapped.model, "deepseek/deepseek-v4.1-flash-1214");
    assert.equal(mapped.createdAt, "2026-12-30T15:00:00.000Z");
    assert.equal(mapped.fingerprint, FINGERPRINT);
  });

  it("fromCoachRow sem linha devolve null", () => {
    assert.equal(fromCoachRow(null), null);
    assert.equal(fromCoachRow(undefined), null);
  });

  it("toCoachRow omite user_id e inclui fingerprint, jsonb e model", () => {
    const row = toCoachRow(
      coachPayload({
        user_id: USER_A,
        userId: USER_A,
        id: "should-not-go",
      })
    );
    assert.equal(row.fingerprint, FINGERPRINT);
    assert.deepEqual(row.analysis, { summary: ANALYSIS_TEXT });
    assert.deepEqual(row.tactical_themes, ["garfo"]);
    assert.deepEqual(row.critical_moments, [{ ply: 12, played: "Cf3" }]);
    assert.deepEqual(row.study_concepts, ["desenvolvimento"]);
    assert.equal(row.model, "deepseek/deepseek-v4.1-flash-1214");
    assert.equal(Object.hasOwn(row, "user_id"), false);
    assert.equal(Object.hasOwn(row, "userId"), false);
    assert.equal(Object.hasOwn(row, "id"), false);
    assert.equal(Object.hasOwn(row, "created_at"), false);
  });
});

describe("mapCoachError", () => {
  it("rede vira conexão e o resto é genérico sem ecoar PII", () => {
    assert.equal(mapCoachError(new TypeError("Failed to fetch")), CLOUD_COACH_MESSAGES.connection);
    assert.equal(mapCoachError({ message: `${ANALYSIS_TEXT} ${EMAIL}` }), CLOUD_COACH_MESSAGES.generic);
    assert.equal(mapCoachError({ message: PGN }, "read"), CLOUD_COACH_MESSAGES.read);
    assert.equal(mapCoachError({ message: ANALYSIS_TEXT }).includes(ANALYSIS_TEXT), false);
    for (const message of Object.values(CLOUD_COACH_MESSAGES)) {
      assert.equal(message.includes(ANALYSIS_TEXT), false);
      assert.equal(message.includes(NICK), false);
      assert.equal(message.includes(EMAIL), false);
    }
  });
});

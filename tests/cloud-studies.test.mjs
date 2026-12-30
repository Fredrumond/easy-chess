import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLOUD_STUDIES_MESSAGES,
  CLOUD_STUDIES_TABLE,
  createCloudStudies,
  fromStudyRow,
  toStudyRow,
} from "../js/cloud-studies.js";

const STUDY_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const NOTE = "nota pessoal da siciliana";

function study(overrides = {}) {
  return {
    id: STUDY_ID,
    name: "Siciliana",
    color: "black",
    lines: [["e4", "c5"], ["e4", "c5", "Nf3"]],
    notes: { "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR b": NOTE },
    createdAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

function studyRow(overrides = {}) {
  return {
    id: STUDY_ID,
    user_id: "11111111-1111-1111-1111-111111111111",
    name: "Siciliana",
    color: "black",
    lines: [["e4", "c5"]],
    notes: { fen: NOTE },
    created_at: "2026-12-01T12:00:00.000Z",
    updated_at: "2026-12-02T12:00:00.000Z",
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
  list = [],
  listError,
  upsertError,
  deleteError,
  throwOnList,
  throwOnUpsert,
  throwOnDelete,
} = {}) {
  const upserts = [];
  const deletes = [];
  return {
    from(table) {
      return {
        select() {
          return {
            order() {
              if (throwOnList) throw throwOnList;
              if (listError) return thenableQuery({ data: null, error: listError });
              return thenableQuery({ data: list, error: null, table });
            },
          };
        },
        upsert(payload, options) {
          upserts.push({ table, payload, options });
          if (throwOnUpsert) throw throwOnUpsert;
          if (upsertError) return thenableQuery({ data: null, error: upsertError });
          return thenableQuery({
            data: { ...payload, id: payload.id || STUDY_ID, created_at: "2026-12-30T00:00:00.000Z" },
            error: null,
          });
        },
        delete() {
          return {
            eq(column, value) {
              deletes.push({ table, column, value });
              if (throwOnDelete) throw throwOnDelete;
              if (deleteError) return thenableQuery({ data: null, error: deleteError });
              return thenableQuery({ data: [], error: null });
            },
          };
        },
      };
    },
    upserts,
    deletes,
  };
}

function configured(overrides = {}) {
  const client = createClientStub(overrides);
  const cloud = createCloudStudies({ getClient: () => client });
  return { cloud, client };
}

function assertSafeMessage(result) {
  if (typeof result.message === "string") {
    assert.equal(result.message.includes(NOTE), false);
    assert.equal(result.message.includes("Siciliana"), false);
  }
}

describe("createCloudStudies sem cliente", () => {
  it("getClient ausente devolve indisponível", async () => {
    const cloud = createCloudStudies({});
    const listed = await cloud.listStudies();
    const saved = await cloud.upsertStudy(study());
    const removed = await cloud.deleteStudy(STUDY_ID);
    assert.equal(listed.ok, false);
    assert.equal(saved.ok, false);
    assert.equal(removed.ok, false);
    assert.equal(listed.message, CLOUD_STUDIES_MESSAGES.unavailable);
    assertSafeMessage(listed);
  });
});

describe("listStudies, upsertStudy e deleteStudy", () => {
  it("lista mapeia as linhas da conta", async () => {
    const { cloud } = configured({ list: [studyRow()] });
    const result = await cloud.listStudies();
    assert.equal(result.ok, true);
    assert.equal(result.studies.length, 1);
    assert.equal(result.studies[0].id, STUDY_ID);
    assert.equal(result.studies[0].name, "Siciliana");
    assert.equal(result.studies[0].color, "black");
    assert.deepEqual(result.studies[0].lines, [["e4", "c5"]]);
    assert.equal(result.studies[0].notes.fen, NOTE);
  });

  it("upsertStudy não envia user_id e preserva id UUID", async () => {
    const { cloud, client } = configured();
    const result = await cloud.upsertStudy(study());
    assert.equal(result.ok, true);
    assert.equal(client.upserts.length, 1);
    assert.equal(client.upserts[0].table, CLOUD_STUDIES_TABLE);
    assert.equal(client.upserts[0].payload.id, STUDY_ID);
    assert.equal(client.upserts[0].payload.name, "Siciliana");
    assert.equal(client.upserts[0].payload.color, "black");
    assert.equal(Object.hasOwn(client.upserts[0].payload, "user_id"), false);
    assert.equal(result.study.id, STUDY_ID);
  });

  it("id local st- não vai como PK", async () => {
    const { cloud, client } = configured();
    await cloud.upsertStudy(study({ id: "st-abc123" }));
    assert.equal(Object.hasOwn(client.upserts[0].payload, "id"), false);
  });

  it("deleteStudy chama delete com o id", async () => {
    const { cloud, client } = configured();
    const result = await cloud.deleteStudy(STUDY_ID);
    assert.equal(result.ok, true);
    assert.equal(client.deletes.length, 1);
    assert.equal(client.deletes[0].table, CLOUD_STUDIES_TABLE);
    assert.deepEqual(client.deletes[0], { table: CLOUD_STUDIES_TABLE, column: "id", value: STUDY_ID });
  });

  it("erro de rede na exclusão devolve conexão sem notas", async () => {
    const { cloud } = configured({ throwOnDelete: new TypeError("Failed to fetch") });
    const result = await cloud.deleteStudy(STUDY_ID);
    assert.equal(result.ok, false);
    assert.equal(result.message, CLOUD_STUDIES_MESSAGES.connection);
    assertSafeMessage(result);
  });
});

describe("toStudyRow e fromStudyRow", () => {
  it("preservam name, color, lines e notes", () => {
    const row = toStudyRow(study());
    assert.equal(row.id, STUDY_ID);
    assert.equal(row.name, "Siciliana");
    assert.equal(row.color, "black");
    assert.deepEqual(row.lines, [["e4", "c5"], ["e4", "c5", "Nf3"]]);
    assert.equal(row.notes["rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR b"], NOTE);
    assert.equal(Object.hasOwn(row, "user_id"), false);
    const mapped = fromStudyRow({
      ...row,
      created_at: "2026-12-01T12:00:00.000Z",
    });
    assert.equal(mapped.id, STUDY_ID);
    assert.equal(mapped.name, "Siciliana");
    assert.equal(mapped.color, "black");
    assert.deepEqual(mapped.lines, row.lines);
    assert.equal(mapped.notes["rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR b"], NOTE);
  });

  it("color inválida vira white e linhas vazias viram [[]]", () => {
    const row = toStudyRow({ name: "Aberto", color: "green", lines: "lixo", notes: NOTE });
    assert.equal(row.color, "white");
    assert.deepEqual(row.lines, [[]]);
    assert.deepEqual(row.notes, {});
  });
});

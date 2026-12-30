import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createAccountStudies,
  studiesGateCopy,
  studiesViewState,
  STUDIES_MESSAGES,
} from "../js/account-studies.js";
import { createStudy, listStudies, replaceStudies } from "../js/studies.js?v=20261230";

const USER_A = "11111111-1111-1111-1111-111111111111";
const NOTE = "nota pessoal";

function sessionOf(userId) {
  return { userId, email: "ana@example.com" };
}

function remoteStudy(overrides = {}) {
  return {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    name: "Siciliana",
    color: "black",
    lines: [["e4", "c5"]],
    notes: { fen: NOTE },
    createdAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

function createSession(overrides = {}) {
  return createAccountStudies({
    listStudies: async () => ({ ok: true, studies: [] }),
    upsertStudy: async (study) => ({ ok: true, study }),
    deleteStudy: async () => ({ ok: true }),
    ...overrides,
  });
}

describe("studiesGateCopy", () => {
  it("signed-out aponta para conta e não diz que Estudos abre sem login", () => {
    const copy = studiesGateCopy("signed-out");
    assert.equal(copy.href, "#/conta");
    assert.match(copy.body, /exige conta conectada/i);
    assert.equal(/abertos sem login/i.test(copy.body), false);
    assert.equal(/continuam abertos/i.test(copy.body), false);
    assert.equal(studiesGateCopy("error").retry, true);
    assert.equal(studiesGateCopy("ready"), null);
  });
});

describe("studiesViewState", () => {
  it("cobre os status da sessão de estudos", () => {
    assert.equal(studiesViewState({ session: null, loading: false, error: "", studies: [] }), "signed-out");
    assert.equal(studiesViewState({ session: sessionOf(USER_A), loading: true, error: "", studies: [] }), "loading");
    assert.equal(
      studiesViewState({ session: sessionOf(USER_A), loading: false, error: "falhou", studies: [] }),
      "error"
    );
    assert.equal(studiesViewState({ session: sessionOf(USER_A), loading: false, error: "", studies: [] }), "empty");
    assert.equal(
      studiesViewState({ session: sessionOf(USER_A), loading: false, error: "", studies: [remoteStudy()] }),
      "ready"
    );
    assert.equal(
      studiesViewState({ session: sessionOf(USER_A), loading: true, error: "", studies: [remoteStudy()] }),
      "ready"
    );
  });
});

describe("createAccountStudies", () => {
  beforeEach(() => {
    replaceStudies([]);
  });

  it("sem userId fica signed-out", async () => {
    let called = 0;
    const session = createSession({
      listStudies: async () => {
        called += 1;
        return { ok: true, studies: [remoteStudy()] };
      },
    });
    await session.load(null);
    assert.equal(session.status(), "signed-out");
    assert.deepEqual(session.studies(), []);
    assert.equal(called, 0);
  });

  it("loading durante list e ready com itens", async () => {
    const seen = [];
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [remoteStudy()] }),
    });
    session.subscribe((snap) => seen.push(snap.status));
    await session.load(sessionOf(USER_A));
    assert.ok(seen.includes("loading"));
    assert.equal(session.status(), "ready");
    assert.equal(session.studies()[0].name, "Siciliana");
  });

  it("{ ok: false } vira error com lista vazia", async () => {
    const session = createSession({
      listStudies: async () => ({ ok: false, message: `falhou ${NOTE}` }),
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "error");
    assert.deepEqual(session.studies(), []);
    assert.equal(session.errorMessage().includes(NOTE), false);
  });

  it("lista vazia vira empty", async () => {
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [] }),
    });
    await session.load(sessionOf(USER_A));
    assert.equal(session.status(), "empty");
  });

  it("clear esvazia e não deixa estudo residual na memória", async () => {
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [remoteStudy()] }),
    });
    await session.load(sessionOf(USER_A));
    session.clear();
    assert.equal(session.status(), "signed-out");
    assert.deepEqual(listStudies(), []);
  });

  it("criar atualiza memória na hora e upsert falho não reverte", async () => {
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [] }),
      upsertStudy: async () => ({
        ok: false,
        message: "Não foi possível guardar o estudo na conta. Tente de novo.",
      }),
    });
    await session.load(sessionOf(USER_A));
    const study = createStudy({ name: "Novo", color: "white", moves: ["e4"] });
    const result = await session.persistStudy(study);
    assert.equal(result.ok, false);
    assert.equal(listStudies().length, 1);
    assert.equal(listStudies()[0].name, "Novo");
    assert.equal(result.message.includes("Novo"), false);
    assert.equal(result.message.includes(NOTE), false);
  });

  it("excluir some da memória e falha restaura o estudo", async () => {
    const study = remoteStudy();
    let deleted = 0;
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [study] }),
      deleteStudy: async () => {
        deleted += 1;
        return { ok: false, message: "Não foi possível excluir o estudo. Tente de novo." };
      },
    });
    await session.load(sessionOf(USER_A));
    const result = await session.persistDelete(study.id);
    assert.equal(result.ok, false);
    assert.equal(deleted, 1);
    assert.equal(listStudies().length, 1);
    assert.equal(listStudies()[0].id, study.id);
  });

  it("excluir com ok tira da memória e chama deleteStudy", async () => {
    const study = remoteStudy();
    const deletes = [];
    const session = createSession({
      listStudies: async () => ({ ok: true, studies: [study] }),
      deleteStudy: async (id) => {
        deletes.push(id);
        return { ok: true };
      },
    });
    await session.load(sessionOf(USER_A));
    const result = await session.persistDelete(study.id);
    assert.equal(result.ok, true);
    assert.deepEqual(deletes, [study.id]);
    assert.deepEqual(listStudies(), []);
    assert.equal(session.status(), "empty");
  });

  it("segundo load do mesmo userId não busca de novo", async () => {
    let calls = 0;
    const session = createSession({
      listStudies: async () => {
        calls += 1;
        return { ok: true, studies: [remoteStudy()] };
      },
    });
    await session.load(sessionOf(USER_A));
    await session.load(sessionOf(USER_A));
    assert.equal(calls, 1);
    assert.equal(session.status(), "ready");
    assert.equal(session.studies().length, 1);
  });
});

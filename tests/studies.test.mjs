import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  addMove,
  clean,
  createStudy,
  cutAt,
  deleteStudy,
  listStudies,
  replaceStudies,
  studiesVersion,
} from "../js/studies.js";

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

describe("clean", () => {
  it("rejeita lixo, color só white/black e notas só string não vazia", () => {
    assert.equal(clean(null), null);
    assert.equal(clean("estudo"), null);
    assert.equal(clean([]), null);
    const study = clean({
      name: "Siciliana",
      color: "green",
      lines: [["e4", "c5"], "lixo", []],
      notes: { a: "plano", b: "  ", c: 12, d: "" },
    });
    assert.equal(study.color, "white");
    assert.deepEqual(study.lines, [["e4", "c5"]]);
    assert.deepEqual(study.notes, { a: "plano" });
  });
});

describe("replaceStudies e listStudies", () => {
  beforeEach(() => {
    installStorage();
    replaceStudies([]);
  });

  it("não chamam localStorage", () => {
    localStorage.setItem("easy_chess_studies_v1", JSON.stringify([{ id: "st-old", name: "Antigo", color: "black", lines: [["e4"]] }]));
    let writes = 0;
    const originalSet = localStorage.setItem;
    localStorage.setItem = (...args) => {
      writes += 1;
      originalSet.apply(localStorage, args);
    };
    replaceStudies([{ name: "Novo", color: "black", lines: [["e4", "c5"]] }]);
    const listed = listStudies();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].name, "Novo");
    assert.equal(listed[0].color, "black");
    assert.equal(writes, 0);
    assert.equal(JSON.parse(localStorage.getItem("easy_chess_studies_v1"))[0].name, "Antigo");
  });

  it("createStudy usa UUID e não grava no navegador", () => {
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const study = createStudy({ name: "Italiana", color: "white", moves: ["e4", "e5"] });
    assert.match(study.id, uuidRe);
    assert.equal(study.id.startsWith("st-"), false);
    assert.equal(localStorage.getItem("easy_chess_studies_v1"), null);
    deleteStudy(study.id);
    assert.equal(listStudies().length, 0);
  });

  it("addMove e cutAt mutam só a memória", () => {
    const study = createStudy({ name: "Teste", color: "white", moves: ["e4"] });
    const before = studiesVersion();
    assert.equal(addMove(study, ["e4"], "e5"), true);
    cutAt(study, ["e4", "e5"]);
    assert.deepEqual(study.lines, [["e4"]]);
    assert.ok(studiesVersion() >= before);
  });
});

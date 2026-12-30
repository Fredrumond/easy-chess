import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRIVACY_TEXT, SIGNED_IN_NOTE, VISITOR_INTRO } from "../js/account.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return readFileSync(join(root, relativePath), "utf8");
}

describe("textos da conta e do Como funciona", () => {
  it("privacidade e visitante não dizem que partidas existem só no navegador", () => {
    for (const text of [PRIVACY_TEXT, VISITOR_INTRO, SIGNED_IN_NOTE]) {
      assert.match(text, /conta/i);
      assert.doesNotMatch(text, /partidas e estudos continuam neste navegador/i);
      assert.doesNotMatch(text, /partidas existem só/i);
    }
    assert.match(PRIVACY_TEXT, /as partidas ficam na conta/);
    assert.match(PRIVACY_TEXT, /Chess\.com/);
    assert.match(PRIVACY_TEXT, /outras origens vêm depois/);
    assert.match(PRIVACY_TEXT, /outro dispositivo/);
    assert.match(VISITOR_INTRO, /login é opcional/i);
    assert.match(VISITOR_INTRO, /Chess\.com/);
    assert.doesNotMatch(PRIVACY_TEXT, /arquivo PGN continua só neste navegador/i);
  });
});

describe("index.html sem backup JSON", () => {
  const html = read("index.html");

  it("não oferece exportar nem restaurar JSON", () => {
    assert.equal(html.includes("backup-input"), false);
    assert.equal(html.includes("Exportar JSON"), false);
    assert.equal(html.includes("Restaurar JSON"), false);
    assert.equal(html.includes("Exportar backup"), false);
    assert.equal(html.includes("Restaurar backup"), false);
    assert.doesNotMatch(html, /<h2 class="panel-label">Backup<\/h2>/);
  });

  it("mantém importar PGN e exportar PGN", () => {
    assert.match(html, /Exportar PGN/);
    assert.match(html, /Importar PGN/);
    assert.match(html, /id="btn-export-pgn"/);
    assert.match(html, /id="file-input"/);
  });

  it("Como funciona descreve partidas na conta, Chess.com nesta versão e login opcional", () => {
    assert.match(html, /login é opcional/i);
    assert.match(html, /as partidas ficam na conta/);
    assert.match(html, /Nesta versão entram as sincronizadas com o Chess\.com/);
    assert.match(html, /outro dispositivo/);
    assert.doesNotMatch(html, /arquivo PGN continua só neste navegador/);
  });
});

describe("app.js sem handlers de backup JSON", () => {
  const app = read("js/app.js");

  it("não referencia backupInput nem exportar JSON", () => {
    assert.equal(app.includes("backupInput"), false);
    assert.doesNotMatch(app, /btn-export(?!-pgn)/);
    assert.equal(app.includes("easy-chess-backup"), false);
    assert.equal(app.includes("listStudies"), false);
    assert.equal(app.includes("replaceStudies"), false);
  });
});

describe("sync Chess.com grava na importação", () => {
  const app = read("js/app.js");

  it("não filtra meses pela âncora e não envia em lote no final", () => {
    const helper = app.slice(
      app.indexOf("async function finishSuccessfulChessComSync("),
      app.indexOf("function finishSyncImport(")
    );
    assert.match(helper, /markChessComSynced/);
    assert.doesNotMatch(helper, /pushAccountGames/);

    const sync = app.slice(app.indexOf("async function syncChessCom("), app.indexOf("async function importFiles("));
    assert.equal(sync.includes("monthEndsBefore"), false);
    assert.equal(sync.includes("importAnchor"), false);
    assert.match(sync, /commitNewAccountGames|importPgnText/);
    assert.match(sync, /if \(!archives\.length\)[\s\S]*?finishSuccessfulChessComSync/);
  });
});

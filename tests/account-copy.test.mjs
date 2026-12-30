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

const FORBIDDEN = [
  /login é opcional/i,
  /nenhuma tela exige conta/i,
  /histórico deste navegador/i,
  /partidas e estudos continuam neste navegador/i,
  /partidas existem só/i,
  /arquivo PGN continua só neste navegador/i,
  /estudos e Como funciona continuam abertos/i,
  /análises do motor, estudos e o nick continuam neste navegador/i,
  /estudos e análises do motor continuam neste navegador/i,
];

function assertNoForbidden(text) {
  for (const pattern of FORBIDDEN) {
    assert.doesNotMatch(text, pattern);
  }
}

describe("textos da conta e do Como funciona", () => {
  it("privacidade descreve partidas na conta e PGN com nomes de terceiros", () => {
    assertNoForbidden(PRIVACY_TEXT);
    assert.match(PRIVACY_TEXT, /conta/i);
    assert.match(PRIVACY_TEXT, /PGN/);
    assert.match(PRIVACY_TEXT, /nomes de outras pessoas/);
    assert.match(PRIVACY_TEXT, /análises do motor/i);
    assert.match(PRIVACY_TEXT, /análise do treinador/i);
    assert.match(PRIVACY_TEXT, /inteligência artificial/i);
    assert.match(PRIVACY_TEXT, /sem os nomes/i);
    assert.match(PRIVACY_TEXT, /nick/i);
    assert.match(PRIVACY_TEXT, /estudos/i);
    assert.match(PRIVACY_TEXT, /canal de contato/i);
    assert.doesNotMatch(PRIVACY_TEXT, /continuam neste navegador/i);
    assert.doesNotMatch(PRIVACY_TEXT, /partida inteira/i);
    assert.doesNotMatch(PRIVACY_TEXT, /com os nomes vai/i);
  });

  it("visitante explica que ver partidas e estudos exige entrar", () => {
    assertNoForbidden(VISITOR_INTRO);
    assert.match(VISITOR_INTRO, /exige entrar na conta/i);
    assert.match(VISITOR_INTRO, /estudos/i);
    assert.match(VISITOR_INTRO, /Como funciona continua aberto/i);
    assert.doesNotMatch(VISITOR_INTRO, /abertos sem login/i);
  });

  it("conectado: sair esconde os dados neste navegador e eles ficam na conta", () => {
    assertNoForbidden(SIGNED_IN_NOTE);
    assert.match(SIGNED_IN_NOTE, /esconde os dados da conta neste navegador/i);
    assert.match(SIGNED_IN_NOTE, /permanecem na conta/);
    assert.doesNotMatch(SIGNED_IN_NOTE, /continuam neste navegador/i);
  });
});

describe("index.html sem backup JSON e sem apagar lista", () => {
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

  it("Como funciona descreve partidas na conta e login exigido para vê-las", () => {
    assertNoForbidden(html);
    assert.match(html, /exige conta conectada/);
    assert.match(html, /Como funciona continua aberto/);
    assert.match(html, /Toda partida importada fica na conta/);
    assert.match(html, /PGN com nomes de outras pessoas/);
    assert.doesNotMatch(html, /Nesta versão entram as sincronizadas com o Chess\.com/);
    assert.doesNotMatch(html, /Login opcional/);
    assert.doesNotMatch(html, /Estudos e Como funciona continuam abertos/);
    assert.match(html, /treinador/i);
    assert.match(html, /inteligência artificial/);
    assert.doesNotMatch(html, /aberto a todas as contas/);
  });

  it("não contém botão nem zona de apagar partidas", () => {
    assert.equal(html.includes("btn-clear"), false);
    assert.equal(html.includes("Apagar tudo"), false);
    assert.equal(html.includes("Apagar todas as partidas"), false);
  });

  it("Dados deixa de dizer que só entra o que é mais novo", () => {
    assert.doesNotMatch(html, /só o que é mais novo/);
    assert.doesNotMatch(html, /Só entram partidas mais novas que as já salvas/);
    assert.match(html, /ainda não estiver na conta|ainda não estão na conta/);
  });
});

describe("app.js sem handlers de backup JSON nem limpar lista", () => {
  const app = read("js/app.js");

  it("não referencia backupInput nem exportar JSON", () => {
    assert.equal(app.includes("backupInput"), false);
    assert.doesNotMatch(app, /btn-export(?!-pgn)/);
    assert.equal(app.includes("easy-chess-backup"), false);
    assert.doesNotMatch(app, /from ["']\.\/studies\.js/);
    assert.equal(app.includes("replaceStudies"), false);
  });

  it("não registra handler de limpar lista", () => {
    assert.equal(app.includes("btn-clear"), false);
    assert.equal(app.includes("clearBtn"), false);
    assert.equal(app.includes("Lista limpa"), false);
    assert.doesNotMatch(app, /Apagar todas as partidas/);
  });
});

describe("README alinhado à conta", () => {
  const readme = read("README.md");

  it("não diz que o login é opcional para ver partidas", () => {
    assertNoForbidden(readme);
    assert.match(readme, /exige conta conectada/);
    assert.match(readme, /Como funciona continua aberto/);
    assert.match(readme, /PGN/);
    assert.match(readme, /Tema e menu recolhido/);
    assert.match(readme, /sessão do login fica no navegador/i);
    assert.match(readme, /treinador/i);
    assert.match(readme, /não está aberta a todas as contas/);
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

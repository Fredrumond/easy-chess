import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeAccountFields } from "../js/store.js";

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

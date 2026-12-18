/**
 * Saídas reais: a primeira vez que cada partida deixa o repertório da sua cor.
 * O treino não decorre a linha inteira. Ele pede o seu lance só nestes buracos:
 * a posição em que você saiu, ou a posição em que o adversário saiu e o
 * repertório ainda tem um lance seu para conferir.
 */

import { bookForColor, booksForColor } from "./repertoire.js?v=20261128";
import { playedAtFromParts } from "./pgn.js?v=20261128";

function fenKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

function yourMoveAt(color, fen) {
  const book = bookForColor(color, fen);
  if (!book || !book.mine || !book.accepted.length) return null;
  const primary = book.move || book.accepted[0];
  let from = "";
  let to = "";
  try {
    const chess = new Chess(fen);
    const mv = chess.move(primary);
    if (mv) {
      from = mv.from;
      to = mv.to;
    }
  } catch (_) {}
  return {
    key: fenKey(fen),
    fen,
    accepted: book.accepted.slice(),
    move: primary,
    main: book.move || null,
    from,
    to,
    names: book.names.slice(),
  };
}

function scanGame(game, color, sans) {
  let chess;
  try {
    chess = new Chess();
  } catch (_) {
    return null;
  }
  const path = [];
  let entered = false;
  for (let ply = 0; ply < sans.length; ply++) {
    const fen = chess.fen();
    const book = bookForColor(color, fen);
    if (!book) break;
    const raw = sans[ply];
    if (!raw) break;
    const mv = chess.move(raw);
    if (!mv) break;
    if (book.accepted.includes(mv.san)) {
      entered = true;
      path.push(mv.san);
      continue;
    }
    const kind = book.mine ? "me" : "opp";
    if (kind === "opp" && !entered) break;

    let train = null;
    let mode = null;
    let via = "";
    if (kind === "me") {
      train = yourMoveAt(color, fen);
      mode = "me";
    } else {
      train = yourMoveAt(color, chess.fen());
      if (train) mode = "back";
      if (!train) {
        via = book.move || book.accepted[0] || "";
        if (via) {
          try {
            const hypo = new Chess(fen);
            const bookMove = hypo.move(via);
            if (bookMove) {
              via = bookMove.san;
              train = yourMoveAt(color, hypo.fen());
              if (train) mode = "line";
            }
          } catch (_) {}
        }
      }
    }
    if (train) train.mode = mode;

    const reps = booksForColor(color, fen).map(({ rep }) => ({ id: rep.id, name: rep.name }));
    const at = playedAtFromParts(game.date || "", game.endTime || "") || 0;
    return {
      gameId: game.id,
      number: game.number || 0,
      date: game.date || "",
      at,
      color,
      kind,
      fen,
      san: mv.san,
      instead: book.accepted.slice(),
      via,
      path: path.slice(),
      ply,
      reps,
      names: book.names.slice(),
      white: game.white || "",
      black: game.black || "",
      opponent: color === "white" ? game.black || "" : game.white || "",
      train,
    };
  }
  return null;
}

let cache = { sig: "", exits: [] };

export function scanExits(games, myName, colorOf, sansOf) {
  const list = games || [];
  const first = list[0];
  const last = list[list.length - 1];
  const sig = `${myName || ""}|${list.length}|${first ? first.id : ""}|${last ? last.id : ""}`;
  if (cache.sig === sig) return cache.exits;
  const exits = [];
  if (typeof Chess !== "undefined") {
    for (const game of list) {
      const color = colorOf(game);
      if (color !== "white" && color !== "black") continue;
      const exit = scanGame(game, color, sansOf(game) || []);
      if (exit) exits.push(exit);
    }
  }
  exits.sort((a, b) => b.at - a.at || (b.number || 0) - (a.number || 0));
  cache = { sig, exits };
  return exits;
}

const MODE_RANK = { me: 3, back: 2, line: 1 };

function fresher(a, b) {
  if (a.at !== b.at) return a.at > b.at;
  return (a.number || 0) > (b.number || 0);
}

function itemFrom(exit) {
  const train = exit.train;
  return {
    key: train.key,
    fen: train.fen,
    accepted: train.accepted,
    move: train.move,
    main: train.main,
    from: train.from,
    to: train.to,
    mode: train.mode,
    played: exit.san,
    instead: exit.instead.slice(),
    via: exit.via || "",
    names: train.names.slice(),
    color: exit.color,
    gameId: exit.gameId,
    number: exit.number,
    opponent: exit.opponent,
    date: exit.date,
    at: exit.at,
    ply: exit.ply,
    exitPath: exit.path.slice(),
    count: 1,
  };
}

/** Uma posição por buraco. Saída sua ganha da saída do adversário na mesma casa. */
export function trainPool(exits) {
  const map = new Map();
  for (const exit of exits) {
    if (!exit.train) continue;
    const key = exit.train.key;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, itemFrom(exit));
      continue;
    }
    prev.count++;
    const incoming = itemFrom(exit);
    incoming.count = prev.count;
    const betterMode = (MODE_RANK[incoming.mode] || 0) > (MODE_RANK[prev.mode] || 0);
    const sameNewer = incoming.mode === prev.mode && fresher(incoming, prev);
    if (betterMode || sameNewer) map.set(key, incoming);
  }
  return [...map.values()].sort((a, b) => b.at - a.at || (b.number || 0) - (a.number || 0));
}

function joinNames(names) {
  const list = [...new Set((names || []).filter(Boolean))];
  if (!list.length) return "Repertório";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} e ${list[1]}`;
  return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

/**
 * Buracos da início.
 * own: a saída sua mais recente de cada linha.
 * opp: posição em que o adversário saiu e o lance ainda não foi treinado.
 */
export function buildHoles(exits, trained, cards) {
  const trainedSet = trained instanceof Set ? trained : new Set(trained || []);
  const byRep = new Map();
  for (const exit of exits) {
    if (exit.kind !== "me" || !exit.train) continue;
    const reps = exit.reps.length ? exit.reps : exit.names.map((name) => ({ id: name, name }));
    for (const rep of reps) {
      const prev = byRep.get(rep.id);
      if (!prev || fresher(exit, prev.exit)) byRep.set(rep.id, { exit, rep });
    }
  }
  const groups = new Map();
  for (const { exit, rep } of byRep.values()) {
    const id = `${exit.gameId}:${exit.ply}`;
    let group = groups.get(id);
    if (!group) {
      group = { exit, reps: [] };
      groups.set(id, group);
    }
    if (!group.reps.some((item) => item.id === rep.id)) group.reps.push(rep);
  }
  const own = [...groups.values()]
    .sort((a, b) => (fresher(a.exit, b.exit) ? -1 : fresher(b.exit, a.exit) ? 1 : 0))
    .map((group) => ({
      title: joinNames(group.reps.map((rep) => rep.name)),
      san: group.exit.san,
      instead: group.exit.instead.slice(),
      date: group.exit.date,
      number: group.exit.number,
      trainKey: group.exit.train.key,
      color: group.exit.color,
      path: group.exit.path.slice(),
      filter: "me",
    }));

  const ownKeys = new Set(own.map((row) => row.trainKey));
  const oppMap = new Map();
  for (const exit of exits) {
    if (exit.kind !== "opp" || !exit.train) continue;
    if (trainedSet.has(exit.train.key) || ownKeys.has(exit.train.key)) continue;
    const prev = oppMap.get(exit.train.key);
    if (!prev || fresher(exit, prev)) oppMap.set(exit.train.key, exit);
  }
  const opp = [...oppMap.values()]
    .sort((a, b) => (fresher(a, b) ? -1 : fresher(b, a) ? 1 : 0))
    .slice(0, 4)
    .map((exit) => ({
      title: joinNames(exit.train.names.length ? exit.train.names : exit.names),
      san: exit.san,
      instead: exit.instead.slice(),
      date: exit.date,
      number: exit.number,
      trainKey: exit.train.key,
      color: exit.color,
      path: exit.path.slice(),
      filter: "opp",
      mode: exit.train.mode,
    }));

  return {
    own,
    opp,
    cards: (cards || []).map((card) => ({ id: card.id, title: card.title })),
  };
}

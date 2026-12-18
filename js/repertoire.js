/**
 * Repertório: a fonte que a ficha, a lista de partidas e o estudo leem.
 * Cada entrada tem cor, linha principal, variantes aceitas e o lance seu
 * em cada posição alcançada por essa linha ou por uma variante.
 * O livro também guarda, na vez do adversário, os lances que mantêm a linha.
 * Lances em SAN, a partir da posição inicial. Um lance pode ser "SAN"
 * ou ["SAN", "comentário"].
 */

const RAW = [
  {
    id: "london",
    name: "Sistema Londres",
    color: "white",
    main: [
      ["d4", "Ocupa o centro e controla e5 e c5."],
      "d5",
      ["Bf4", "O bispo sai antes de e3. Se jogar e3 primeiro, ele fica preso atrás dos próprios peões."],
      "Nf6",
      ["e3", "Reforça d4 e libera o bispo f1."],
      "c5",
      ["c3", "Fecha a pirâmide c3–d4–e3. Se as pretas trocarem em d4, você retoma com peão e mantém o centro."],
      "Nc6",
      ["Nd2", "Cavalo em d2, não em c3: não bloqueia o peão c3 e apoia e4 e Nf3–e5."],
      "e6",
      ["Ngf3", "Completa o desenvolvimento dos cavalos e prepara Ne5."],
      "Bd6",
      ["Bg3", "Não troque o bispo: mantenha-o. Se …Bxg3, hxg3 abre a coluna h contra o roque preto."],
      "O-O",
      ["Bd3", "O bispo mira h7, alvo clássico do ataque no roque."],
      "b6",
      ["Ne5", "Casa forte: apoiada por d4 e difícil de expulsar. Daqui saem os planos do meio-jogo."],
    ],
    variants: [
      {
        id: "qb6",
        title: "…c5 e …Qb6 (ataque a b2)",
        tag: "comum",
        idea: "Com o bispo fora de c1, b2 ficou sem defesa. Qb3 defende o peão e oferece a troca de damas. Se …Qxb3, axb3 abre a coluna a para a sua torre.",
        moves: [
          "d4", "d5", "Bf4", "c5", "e3", "Nc6", "c3",
          ["Qb6", "Ataca b2 e, de quebra, pressiona d4."],
          ["Qb3", "Defende b2. Se …c4, recue com Qc2 e prepare e4."],
        ],
      },
      {
        id: "cxd4",
        title: "Troca cedo em d4 (…cxd4)",
        tag: "comum",
        idea: "Retome com exd4: o bispo f4 continua forte, a coluna e se abre e a estrutura lembra um Caro-Kann das Trocas invertido, com um tempo a mais para as brancas.",
        moves: [
          "d4", "d5", "Bf4", "c5", "e3",
          ["cxd4", "Troca antes de você jogar c3."],
          ["exd4", "Retome com o peão e. cxd4 também é jogável, mas deixa b2 e a coluna c mais expostos."],
          "Nc6",
          ["c3", "Volta à pirâmide. Agora o plano é Bd3, Nf3, O-O, Re1 e Ne5."],
        ],
      },
      {
        id: "bd6",
        title: "…Bd6 desafiando o bispo",
        tag: "comum",
        idea: "Não troque em d6: isso desenvolveria a dama preta. Bg3 mantém o bispo, e se …Bxg3, hxg3 abre a coluna h contra h7.",
        moves: [
          "d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3",
          ["Bd6", "Oferece a troca dos bispos de casas escuras."],
          ["Bg3", "Mantém o bispo na diagonal h2–b8."],
          "O-O",
          ["Bd3", "Desenvolvimento normal. A dama pode ir a c2 ou e2."],
        ],
      },
      {
        id: "nh5",
        title: "…Nh5 caçando o bispo",
        tag: "atenção",
        idea: "O cavalo em h5 quer o par de bispos. Bg5 (ou Be5) deixa a troca menos favorável e o cavalo fica fora de jogo. Para evitar o lance, jogue h3 a tempo e recue para h2.",
        moves: [
          "d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3", "c5", "c3", "Nc6", "Nbd2",
          ["Nh5", "Ameaça …Nxf4."],
          ["Bg5", "Ataca a dama e evita a troca em f4."],
          "Be7",
          "Bxe7",
          ["Qxe7", "Os bispos saíram, mas o cavalo em h5 ficou mal colocado e precisa voltar."],
        ],
      },
      {
        id: "kid",
        title: "Formação Índia do Rei (…g6, …Bg7, …d6)",
        tag: "plano",
        idea: "O bispo vai para e2, não d3: com o peão em g6, a diagonal até h7 fica fechada. h3 dá a casa h2 ao bispo f4 quando as pretas prepararem …e5.",
        moves: [
          "d4", "Nf6", "Bf4", "g6", "e3", "Bg7", "Nf3", "d6",
          ["h3", "Casa de fuga em h2 para o bispo f4 e controle de g4."],
          "O-O",
          ["Be2", "Desenvolvimento modesto e sólido. Depois vêm O-O e c3 (ou c4)."],
          "Nbd7",
          ["O-O", "Contra …e5, Bh2 mantém a pressão em e5."],
        ],
      },
      {
        id: "bf5",
        title: "Simétrica com …Bf5",
        tag: "plano",
        idea: "O bispo preto saiu da ala da dama e deixou b7 sem defesa. c4 seguido de Qb3 pressiona b7 e d5 de uma vez.",
        moves: [
          "d4", "d5", "Bf4", "Bf5",
          ["c4", "Abandona a pirâmide para atacar d5: aqui c4 é mais forte que c3."],
          "e6",
          "Nc3",
          "c6",
          ["Qb3", "Ataca b7. Depois de …Qb6, c5 ganha espaço com tempo."],
        ],
      },
      {
        id: "dutch",
        title: "Holandesa (…f5)",
        tag: "plano",
        idea: "As pretas controlam e4, mas enfraquecem e5 e a diagonal e8–h5. Use Ne5, h3 e Nbd2. Rupturas com c4 e g4 são boas armas.",
        moves: [
          "d4", "f5", "Bf4", "Nf6", "e3", "e6", "Nf3", "Be7",
          ["h3", "Casa h2 para o bispo e preparação de g4 em alguns casos."],
          "O-O",
          ["Bd3", "Pressiona f5. Depois vêm Nbd2, c3 e O-O."],
        ],
      },
    ],
  },
  {
    id: "philidor",
    name: "Defesa Philidor",
    color: "black",
    main: [
      "e4",
      "e5",
      "Nf3",
      ["d6", "Defende e5 com peão. O cavalo b8 fica livre para ir a d7."],
      "d4",
      ["Nf6", "Primeiro …Nf6, depois …Nbd7. Com essa ordem você evita a armadilha de 3…Nd7 4.Bc4."],
      "Nc3",
      ["Nbd7", "Segundo defensor de e5. Se as brancas trocarem em e5, você retoma com o cavalo ou com o peão."],
      "Bc4",
      ["Be7", "Desenvolve e prepara o roque. O bispo também cobre g5 contra Ng5."],
      "O-O",
      ["O-O", "Rei seguro. A partir daqui o Bxf7+ das brancas não funciona."],
      "Re1",
      ["c6", "Lance-chave: controla d5, abre c7 para a dama e prepara …b5 contra o Bc4."],
      ["a4", "As brancas impedem …b5. Agora os planos são …Re8–Bf8, …exd4 com …d5 ou …Qc7."],
    ],
    variants: [
      {
        id: "dxe5",
        title: "4.dxe5 (troca imediata)",
        tag: "atenção",
        idea: "A linha mais incômoda. Retome o peão com …Nxe4; depois de Qd5, o cavalo volta para c5. As damas saem e o final fica um pouco melhor para as brancas, mas é seguro se você desenvolver e expulsar o cavalo d5 com …c6.",
        moves: [
          "e4", "e5", "Nf3", "d6", "d4", "Nf6",
          ["dxe5", "Troca antes de …Nbd7."],
          ["Nxe4", "Recupera o peão na hora."],
          ["Qd5", "Ataca o cavalo e f7 ao mesmo tempo."],
          ["Nc5", "Defende f7 pela diagonal e salva o cavalo."],
          "Bg5", "Be7", "exd6", "Qxd6", "Nc3",
          ["Qxd5", "Troca as damas. Depois de Nxd5, …Bd6 e …c6 expulsam o cavalo."],
          "Nxd5", "Bd6",
        ],
      },
      {
        id: "g4",
        title: "Ataque com g4",
        tag: "atenção",
        idea: "Algumas brancas avançam g4 cedo para expulsar o Nf6. Aceite o peão com …Nxg4; depois de Rg1, volte com …Ngf6 e continue com …c6 e …h6. Não faça o roque pequeno enquanto a coluna g estiver aberta.",
        moves: [
          "e4", "e5", "Nf3", "d6", "d4", "Nf6", "Nc3", "Nbd7",
          ["g4", "Gambito agressivo contra o Nf6."],
          ["Nxg4", "Aceite: o peão é real."],
          ["Rg1", "A torre ataca g7 e o cavalo g4."],
          ["Ngf6", "Volta a defender. O próximo passo é …c6 e …h6, com o rei ainda no centro."],
        ],
      },
      {
        id: "exchange",
        title: "Variante das trocas (3…exd4)",
        tag: "comum",
        idea: "Alternativa à Hanham: entregue o centro em troca de jogo de peças livre. Desenvolvimento rápido com …Nf6, …Be7, …O-O e …Re8, sempre de olho na pressão contra e4.",
        moves: [
          "e4", "e5", "Nf3", "d6", "d4",
          ["exd4", "Troca no centro: posição mais aberta e menos apertada."],
          "Nxd4", "Nf6", "Nc3", "Be7", "Bc4",
          ["O-O", "Rei seguro. Atenção ao truque …Nxe4 seguido de …d5 (veja Táticas)."],
          "O-O",
        ],
      },
      {
        id: "qxd4",
        title: "4.Qxd4 depois de 3…exd4",
        tag: "comum",
        idea: "A dama central parece forte, mas vira alvo. …Nc6 ganha tempo atacando-a. Se Bb5 cravar o cavalo, …Bd7 desfaz a cravada.",
        moves: [
          "e4", "e5", "Nf3", "d6", "d4", "exd4",
          ["Qxd4", "Recaptura com a dama."],
          "Nf6", "Nc3",
          ["Nc6", "Desenvolve atacando a dama."],
          "Bb5",
          ["Bd7", "Desfaz a cravada. O próximo passo é …Be7 e …O-O."],
        ],
      },
      {
        id: "bc4",
        title: "3.Bc4 (sem d4)",
        tag: "plano",
        idea: "Contra 3.Bc4, desenvolva com …Be7 e …Nf6. Não jogue …Bg4 cedo: é o caminho para o mate de Légal (veja Táticas). Se as brancas jogarem d4, a troca …exd4 leva a posições da variante das trocas, e o truque …Nxe4 com …d5 também funciona aqui.",
        moves: [
          "e4", "e5", "Nf3", "d6",
          ["Bc4", "O bispo mira f7."],
          ["Be7", "Cobre g5 e prepara o roque."],
          "d4", "exd4", "Nxd4", "Nf6", "Nc3",
          ["O-O", "Desenvolvimento completo; o Bc4 fica sem alvo em f7."],
          "O-O",
        ],
      },
    ],
  },
  {
    id: "qgd",
    name: "Gambito da Dama",
    color: "white",
    main: [
      ["d4", "Ocupa o centro e controla e5 e c5."],
      "d5",
      ["c4", "O gambito: o peão c ataca d5. Se as pretas aceitarem, o peão c4 é recuperado com facilidade."],
      "e6",
      ["Nc3", "Mais pressão em d5. O cavalo vai a c3 porque o peão c já saiu."],
      "Nf6",
      ["cxd5", "Variante das Trocas: você define a estrutura agora, antes de …c6 e …dxc4 entrarem no jogo."],
      "exd5",
      ["Bg5", "Crava o cavalo f6, o defensor de d5. Cuidado: …Nbd7 aqui arma a armadilha do elefante (veja Táticas)."],
      "c6",
      ["Qc2", "Impede …Bf5, que trocaria o bom bispo das pretas, e prepara Bd3 na diagonal b1–h7."],
      "Be7",
      ["e3", "Abre caminho para o bispo f1 e reforça d4."],
      "Nbd7",
      ["Bd3", "O bispo mira h7 junto com a dama em c2."],
      "O-O",
      ["Nf3", "Desenvolvimento simples. Nge2 com f3 e e4 é a outra opção (veja Planos)."],
      "Re8",
      ["O-O", "Rei seguro. A partir daqui o plano é o ataque da minoria."],
      "Nf8",
      ["Rab1", "A torre apoia b4–b5, o ataque da minoria contra o peão c6."],
    ],
    variants: [
      {
        id: "qga",
        title: "Gambito da Dama Aceito (2…dxc4)",
        tag: "comum",
        idea: "Não tente segurar o peão. e3 e Bxc4 recuperam o peão com desenvolvimento. As pretas costumam jogar …c5 e …a6: rocar e manter o centro flexível, com e4 ou d5 quando der.",
        moves: [
          "d4", "d5", "c4",
          ["dxc4", "As pretas aceitam o peão, mas não conseguem segurá-lo."],
          ["e3", "Abre a diagonal do bispo f1, que vai recuperar c4."],
          "Nf6",
          ["Bxc4", "Peão recuperado, com o bispo desenvolvido."],
          "e6",
          "Nf3",
          ["c5", "Ataca d4 e libera o jogo das pretas."],
          ["O-O", "Rei seguro antes de decidir o centro."],
          "a6",
          ["Bb3", "Recua antes de …b5, que viria com tempo."],
        ],
      },
      {
        id: "slav",
        title: "Defesa Eslava (2…c6)",
        tag: "comum",
        idea: "As pretas defendem d5 sem fechar o bispo c8. Depois de …dxc4, a4 impede …b5 e o peão volta. O plano é e3, Bxc4, O-O, Qe2 e a ruptura e4.",
        moves: [
          "d4", "d5", "c4",
          ["c6", "Defende d5 e mantém a diagonal do bispo c8 aberta."],
          "Nf3", "Nf6", "Nc3",
          ["dxc4", "Agora sim as pretas tomam, ameaçando …b5."],
          ["a4", "Impede …b5. O peão c4 volta depois de e3 e Bxc4."],
          "Bf5",
          "e3", "e6",
          ["Bxc4", "Peão recuperado."],
          "Bb4",
          ["O-O", "Rocar e preparar Qe2 e e4."],
        ],
      },
      {
        id: "tarrasch",
        title: "Defesa Tarrasch (3…c5)",
        tag: "plano",
        idea: "As pretas aceitam um peão isolado em d5 em troca de peças ativas. O bispo vai a g2, mirando d5. Troque peças e pressione o isolado: no final, ele é uma fraqueza.",
        moves: [
          "d4", "d5", "c4", "e6", "Nc3",
          ["c5", "Contragolpe no centro: as pretas aceitam o peão isolado."],
          "cxd5", "exd5", "Nf3", "Nc6",
          ["g3", "O bispo vai a g2 para pressionar d5."],
          "Nf6",
          "Bg2", "Be7",
          "O-O", "O-O",
          ["Bg5", "Pressiona o cavalo f6, um dos defensores de d5."],
        ],
      },
      {
        id: "albin",
        title: "Contragambito Albin (2…e5)",
        tag: "atenção",
        idea: "As pretas entregam um peão para ter o peão d4 cravado no seu campo. Não jogue e3 (armadilha de Lasker, veja Táticas). Nf3, g3, Bg2 e Nbd2–b3 seguram o peão e5 e atacam d4.",
        moves: [
          "d4", "d5", "c4",
          ["e5", "Gambito das pretas."],
          ["dxe5", "Aceite o peão."],
          ["d4", "O peão d4 incomoda: tira as casas c3 e e3."],
          ["Nf3", "Defende e5. Não jogue e3, que cai na armadilha de Lasker."],
          "Nc6",
          ["g3", "O bispo vai a g2, e o rei roca pequeno."],
          "Be6",
          ["Nbd2", "O cavalo vai a b3 atacar d4."],
          "Qd7",
          ["Bg2", "Desenvolvimento completo. Depois vêm O-O, a3 e b4 ou Nb3."],
        ],
      },
    ],
  },
];

function sanOf(entry) {
  return Array.isArray(entry) ? entry[0] : entry;
}

function noteOf(entry) {
  return Array.isArray(entry) ? entry[1] || "" : "";
}

function positionKey(fen) {
  return String(fen || "").split(" ").slice(0, 4).join(" ");
}

function playLine(id, label, moves) {
  const chess = new Chess();
  const played = [];
  for (const entry of moves) {
    const san = sanOf(entry);
    const res = chess.move(san);
    if (!res) {
      throw new Error(`Repertório ${id}, ${label}: lance ilegal "${san}" depois de ${played.map((m) => m.san).join(" ")}`);
    }
    played.push({
      san: res.san,
      note: noteOf(entry),
      from: res.from,
      to: res.to,
      fen: chess.fen(),
      color: res.color,
    });
  }
  return played;
}

function formatLine(moves) {
  return moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m.san}` : m.san)).join(" ");
}

function isMyTurn(color, fen) {
  const turn = String(fen || "").split(" ")[1];
  return color === "black" ? turn === "b" : turn === "w";
}

function build(raw) {
  const startFen = new Chess().fen();
  const main = playLine(raw.id, "linha principal", raw.main);
  const variants = raw.variants.map((variant) => ({
    id: variant.id,
    title: variant.title,
    tag: variant.tag || "",
    idea: variant.idea || "",
    moves: playLine(raw.id, variant.id, variant.moves),
  }));

  const own = new Map();
  const book = new Map();

  function walk(played, onMain) {
    const board = new Chess();
    const path = [];
    for (const step of played) {
      const fen = board.fen();
      const key = positionKey(fen);
      const mine = isMyTurn(raw.color, fen);
      let slot = book.get(key);
      if (!slot) {
        slot = { fen, key, mine, accepted: [step.san], move: step.san };
        book.set(key, slot);
      } else if (!slot.accepted.includes(step.san)) {
        slot.accepted.push(step.san);
      }
      if (onMain) {
        slot.move = step.san;
        slot.accepted = [step.san, ...slot.accepted.filter((san) => san !== step.san)];
      }
      if (mine) {
        let mineSlot = own.get(key);
        if (!mineSlot) {
          mineSlot = { fen, key, path: path.slice(), move: step.san, accepted: [step.san], onMain };
          own.set(key, mineSlot);
        } else {
          if (!mineSlot.accepted.includes(step.san)) mineSlot.accepted.push(step.san);
          if (onMain) {
            mineSlot.move = step.san;
            mineSlot.onMain = true;
            mineSlot.path = path.slice();
            mineSlot.accepted = [step.san, ...mineSlot.accepted.filter((san) => san !== step.san)];
          }
        }
      }
      board.move(step.san);
      path.push(step.san);
    }
  }

  walk(main, true);
  variants.forEach((variant) => walk(variant.moves, false));

  return {
    id: raw.id,
    name: raw.name || raw.id,
    color: raw.color,
    startFen,
    main,
    variants,
    positions: [...own.values()],
    book,
    line: formatLine(main),
  };
}

const REPERTOIRE = RAW.map(build);
const BY_ID = new Map(REPERTOIRE.map((item) => [item.id, item]));

export function listRepertoire() {
  return REPERTOIRE.slice();
}

export function getRepertoire(id) {
  return BY_ID.get(id) || null;
}

/** Lance do repertório na posição (FEN). null se a posição não é sua, ou não está no livro. */
export function ownMove(id, fen) {
  const rep = getRepertoire(id);
  if (!rep) return null;
  const slot = rep.positions.find((item) => item.key === positionKey(fen));
  return slot ? slot.move : null;
}

/** Todas as linhas do repertório jogadas com essa cor, na ordem do modelo. */
export function repertoiresForColor(color) {
  return REPERTOIRE.filter((item) => item.color === color);
}

/**
 * Posições do livro dessa cor. Cada item é { rep, slot }.
 * Vazio se nenhuma linha dessa cor contém o FEN.
 */
export function booksForColor(color, fen) {
  const key = positionKey(fen);
  const hits = [];
  for (const rep of REPERTOIRE) {
    if (rep.color !== color) continue;
    const slot = rep.book.get(key);
    if (slot) hits.push({ rep, slot });
  }
  return hits;
}

/**
 * Une as linhas dessa cor na posição.
 * accepted: lances que mantêm alguma linha. lines: nomes que aceitam cada lance.
 * move: lance da linha principal, só quando todas as linhas concordam.
 * null se a posição não está no repertório dessa cor.
 */
export function bookForColor(color, fen) {
  const hits = booksForColor(color, fen);
  if (!hits.length) return null;
  const accepted = [];
  const lines = new Map();
  const mainMoves = [];
  for (const { rep, slot } of hits) {
    if (slot.move && !mainMoves.includes(slot.move)) mainMoves.push(slot.move);
    for (const san of slot.accepted) {
      let names = lines.get(san);
      if (!names) {
        names = [];
        lines.set(san, names);
        accepted.push(san);
      }
      if (!names.includes(rep.name)) names.push(rep.name);
    }
  }
  return {
    names: hits.map((hit) => hit.rep.name),
    fen: hits[0].slot.fen,
    mine: hits[0].slot.mine,
    accepted,
    lines,
    move: mainMoves.length === 1 ? mainMoves[0] : null,
  };
}

/**
 * Posição do livro, na sua vez ou na do adversário.
 * accepted: lances que mantêm a linha. move: o da linha principal.
 * mine: true quando o lance é seu. null se o FEN não está no livro.
 */
export function bookAt(id, fen) {
  const rep = getRepertoire(id);
  if (!rep) return null;
  return rep.book.get(positionKey(fen)) || null;
}

/**
 * "line" se o lance (ou o fim da partida) mantém o livro.
 * "me" se você jogou outra coisa. "opp" se o adversário jogou outra coisa.
 * null se a posição não está no repertório.
 */
export function classifyExit(id, fen, san) {
  const slot = bookAt(id, fen);
  if (!slot) return null;
  if (!san || slot.accepted.includes(san)) return "line";
  return slot.mine ? "me" : "opp";
}

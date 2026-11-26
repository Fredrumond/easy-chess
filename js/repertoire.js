/**
 * Repertório: a fonte que a ficha, a lista de partidas e o estudo leem.
 * Cada entrada tem cor, linha principal, variantes aceitas e o lance seu
 * em cada posição alcançada por essa linha ou por uma variante.
 * Lances em SAN, a partir da posição inicial. Um lance pode ser "SAN"
 * ou ["SAN", "comentário"].
 */

const RAW = [
  {
    id: "london",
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

  function walk(played, onMain) {
    const board = new Chess();
    const path = [];
    for (const step of played) {
      const fen = board.fen();
      if (isMyTurn(raw.color, fen)) {
        const key = positionKey(fen);
        let slot = own.get(key);
        if (!slot) {
          slot = { fen, key, path: path.slice(), move: step.san, accepted: [step.san], onMain };
          own.set(key, slot);
        } else {
          if (!slot.accepted.includes(step.san)) slot.accepted.push(step.san);
          if (onMain) {
            slot.move = step.san;
            slot.onMain = true;
            slot.path = path.slice();
            slot.accepted = [step.san, ...slot.accepted.filter((san) => san !== step.san)];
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
    color: raw.color,
    startFen,
    main,
    variants,
    positions: [...own.values()],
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

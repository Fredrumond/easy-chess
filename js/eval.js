export function normUci(uci) {
  return String(uci || "")
    .toLowerCase()
    .replace(/[^a-h1-8nbrq]/g, "");
}

export function scoreToCp(info) {
  if (!info) return 0;
  if (info.mate != null) {
    const sign = info.mate > 0 ? 1 : -1;
    return sign * (100000 - Math.min(99, Math.abs(info.mate)));
  }
  return info.cp || 0;
}

export function toWhite(info, fen) {
  const sign = String(fen).split(" ")[1] === "b" ? -1 : 1;
  return {
    wcp: sign * scoreToCp(info),
    wmate: info && info.mate != null ? sign * info.mate : null,
  };
}

export function whiteShare(wcp) {
  const win = 2 / (1 + Math.exp(-0.00368208 * wcp)) - 1;
  return Math.max(0, Math.min(100, 50 + 50 * win));
}

export function formatEval(wcp, wmate) {
  if (wmate != null && wmate !== 0) {
    return (wmate > 0 ? "+" : "-") + "M" + Math.abs(wmate);
  }
  const pawns = Math.round((wcp / 100) * 10) / 10;
  if (Math.abs(pawns) < 0.05) return "0.0";
  return (pawns > 0 ? "+" : "") + pawns.toFixed(1);
}

export function uciToSan(fen, uci) {
  const u = normUci(uci);
  if (u.length < 4) return uci || "—";
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: u.slice(0, 2),
      to: u.slice(2, 4),
      promotion: u[4] || undefined,
    });
    return move ? move.san : uci;
  } catch (_) {
    return uci;
  }
}

export function terminalResult(fen, depth = 10) {
  try {
    const chess = new Chess(fen);
    if (chess.in_checkmate()) {
      const stm = fen.split(" ")[1];
      return {
        fen,
        bestUci: null,
        cp: null,
        mate: stm === "w" ? -1 : 1,
        depth,
        terminal: "mate",
        discarded: false,
      };
    }
    if (chess.in_draw()) {
      return {
        fen,
        bestUci: null,
        cp: 0,
        mate: null,
        depth,
        terminal: "draw",
        discarded: false,
      };
    }
  } catch (_) {}
  return null;
}

export function getChess() {
  if (typeof Chess === "undefined") {
    throw new Error("vendor/chess.min.js não carregou. Sirva a pasta com python3 -m http.server 8765");
  }
  return new Chess();
}

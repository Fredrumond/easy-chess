import { createCoachApp } from "./http.js";

export { createCoachApp } from "./http.js";
export { analyzeCoachRequest } from "./analyze.js";
export { parseAllowedUserIds, isAllowedUserId } from "./allowlist.js";
export { isEngineComplete, rowReady } from "./engine.js";
export { buildLlmPayload, focusSide } from "./payload.js";
export { delimitPgn } from "./pgn.js";
export { validateCitedMoves, sansEquivalent } from "./san.js";
export { SYSTEM_PROMPT } from "./prompt.js";
export { mapOpenRouterStatus } from "./errors.js";
export { corsHeaders, parseOrigins } from "./cors.js";

const DEFAULT_PORT = 8787;

export function startServer({ env = process.env, fetchFn = fetch, port } = {}) {
  const server = createCoachApp({ env, fetchFn });
  const listenPort = port ?? Number(env.PORT || DEFAULT_PORT);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(listenPort, () => {
      const address = server.address();
      const actual = typeof address === "object" && address ? address.port : listenPort;
      resolve({ server, port: actual });
    });
  });
}

if (import.meta.main) {
  const { port } = await startServer();
  console.log(JSON.stringify({ event: "listen", port }));
}

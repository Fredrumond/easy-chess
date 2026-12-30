import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCoachApp } from "./http.js";

function loadLocalEnv(env = process.env) {
  const file = join(dirname(fileURLToPath(import.meta.url)), ".env");
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (env[key] == null || env[key] === "") env[key] = value;
  }
}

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
  loadLocalEnv();
  const { port } = await startServer();
  console.log(JSON.stringify({ event: "listen", port }));
}

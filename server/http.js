import { createServer } from "node:http";
import { analyzeCoachRequest } from "./analyze.js";
import { corsHeaders, parseOrigins } from "./cors.js";
import { ERROR_CLASS, MESSAGES } from "./errors.js";

const BODY_LIMIT = 4096;

function asText(value) {
  return value == null ? "" : String(value);
}

function requestOrigin(req) {
  return asText(req.headers.origin).trim();
}

function bearerToken(req) {
  const header = asText(req.headers.authorization);
  const match = header.match(/^Bearer\s+(\S+)/i);
  return match ? match[1] : "";
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(Object.assign(new Error("payload"), { code: "PAYLOAD_TOO_LARGE" }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(req, res, status, body, extraHeaders = {}) {
  const origin = requestOrigin(req);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders(origin, extraHeaders.allowedOrigins),
  };
  delete extraHeaders.allowedOrigins;
  Object.assign(headers, extraHeaders);
  res.writeHead(status, headers);
  res.end(body == null ? "" : JSON.stringify(body));
}

function publicBody(result) {
  if (result.ok) {
    return {
      reused: result.reused === true,
      analysis: result.analysis,
    };
  }
  return { message: result.message || MESSAGES.generic };
}

function logResult(result, startedAt, extra = {}) {
  const payload = {
    status: result.status,
    reused: result.ok ? result.reused === true : false,
    model: extra.model || null,
    durationMs: Date.now() - startedAt,
    errorClass: result.ok ? null : result.errorClass || ERROR_CLASS.generic,
  };
  console.log(JSON.stringify(payload));
}

export function createCoachApp({ env = process.env, fetchFn = fetch } = {}) {
  const allowedOrigins = parseOrigins(env.COACH_CORS_ORIGINS);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");

    if (req.method === "OPTIONS") {
      send(req, res, 204, null, { allowedOrigins });
      return;
    }

    if (req.method === "GET" && url.pathname === "/health") {
      send(req, res, 200, { ok: true }, { allowedOrigins });
      return;
    }

    if (req.method === "POST" && url.pathname === "/coach/analyze") {
      const startedAt = Date.now();
      let fingerprint = "";
      let regenerate = false;
      try {
        const raw = await readBody(req);
        const parsed = raw ? JSON.parse(raw) : {};
        fingerprint = parsed?.fingerprint;
        regenerate = parsed?.regenerate === true;
      } catch {
        const result = {
          ok: false,
          status: 400,
          errorClass: ERROR_CLASS.validation,
          message: MESSAGES.fingerprint,
        };
        logResult(result, startedAt);
        send(req, res, 400, publicBody(result), { allowedOrigins });
        return;
      }

      try {
        const result = await analyzeCoachRequest({
          env,
          accessToken: bearerToken(req),
          fingerprint,
          regenerate,
          fetchFn,
        });
        logResult(result, startedAt, { model: result.analysis?.model });
        send(req, res, result.status, publicBody(result), { allowedOrigins });
      } catch (error) {
        const result = {
          ok: false,
          status: 500,
          errorClass: ERROR_CLASS.generic,
          message: MESSAGES.generic,
        };
        logResult(result, startedAt);
        send(req, res, 500, publicBody(result), { allowedOrigins });
      }
      return;
    }

    send(req, res, 404, { message: "Não encontrado." }, { allowedOrigins });
  });

  server.requestTimeout = 10 * 60 * 1000;
  server.headersTimeout = 10 * 60 * 1000 + 1000;
  server.allowedOrigins = allowedOrigins;
  return server;
}

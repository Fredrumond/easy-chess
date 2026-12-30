import { ERROR_CLASS, isTimeoutError, mapOpenRouterStatus, MESSAGES } from "./errors.js";
import { SYSTEM_PROMPT } from "./prompt.js";

export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1214";
export const OPENROUTER_TIMEOUT_MS = 8 * 60 * 1000;

function asText(value) {
  return value == null ? "" : String(value);
}

export function parseModelJson(content) {
  let text = asText(content).trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function fetchWithTimeout(fetchFn, url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetchFn(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export async function requestCoachCompletion({ env, payload, fetchFn = fetch, timeoutMs = OPENROUTER_TIMEOUT_MS } = {}) {
  const model = asText(env.OPENROUTER_MODEL).trim() || DEFAULT_MODEL;
  const key = asText(env.OPENROUTER_API_KEY).trim();
  if (!key) {
    return { ok: false, status: 500, errorClass: ERROR_CLASS.generic, message: MESSAGES.generic, model };
  }
  let response;
  try {
    response = await fetchWithTimeout(
      fetchFn,
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: JSON.stringify(payload) },
          ],
          response_format: { type: "json_object" },
        }),
      },
      timeoutMs
    );
  } catch (error) {
    if (isTimeoutError(error)) {
      return { ok: false, status: 504, errorClass: ERROR_CLASS.timeout, message: MESSAGES.timeout, model };
    }
    return { ok: false, status: 502, errorClass: ERROR_CLASS.generic, message: MESSAGES.generic, model };
  }
  const mapped = mapOpenRouterStatus(response.status);
  if (mapped) return { ok: false, ...mapped, model };
  if (!response.ok) {
    return { ok: false, status: 502, errorClass: ERROR_CLASS.generic, message: MESSAGES.generic, model };
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    return { ok: false, status: 502, errorClass: ERROR_CLASS.generic, message: MESSAGES.generic, model };
  }
  const parsed = parseModelJson(body?.choices?.[0]?.message?.content);
  if (!parsed) {
    return { ok: false, status: 502, errorClass: ERROR_CLASS.generic, message: MESSAGES.generic, model };
  }
  return { ok: true, model, json: parsed };
}

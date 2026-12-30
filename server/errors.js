export const ERROR_CLASS = {
  auth: "auth",
  allowlist: "allowlist",
  engine: "engine",
  validation: "validation",
  cap: "cap",
  timeout: "timeout",
  generic: "generic",
};

export const MESSAGES = {
  auth: "Sessão inválida. Entre de novo.",
  allowlist: "A análise do treinador não está disponível para esta conta.",
  engine: "A análise do motor precisa estar completa antes de pedir a do treinador.",
  fingerprint: "Não foi possível pedir a análise do treinador.",
  validation: "A análise gerada não conferiu com a partida. Tente de novo.",
  cap: "O limite de uso do treinador foi atingido. Tente de novo mais tarde.",
  timeout: "O treinador demorou demais. Tente de novo.",
  generic: "Não foi possível gerar a análise do treinador. Tente de novo.",
};

export function isTimeoutError(error) {
  if (!error) return false;
  if (error.name === "AbortError" || error.name === "TimeoutError") return true;
  const message = String(error.message || "");
  return /aborted|timeout|timed out/i.test(message);
}

export function mapOpenRouterStatus(status) {
  if (status === 402 || status === 429) return { status: 402, errorClass: ERROR_CLASS.cap, message: MESSAGES.cap };
  return null;
}

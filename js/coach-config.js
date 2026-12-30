// URL pública da API do treinador. Vazia = indisponível. Não é segredo.
// Em localhost o app fala com a API local; fora dele, com o serviço coach-api no Railway.
const PRODUCTION_URL = "https://coach-api-production-8b715169.up.railway.app";

function resolveCoachApiUrl() {
  try {
    const host = globalThis.location?.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "http://localhost:8787";
  } catch {
    // Sem location (teste ou leitura fora do navegador).
  }
  return PRODUCTION_URL;
}

export const coachApiUrl = resolveCoachApiUrl();

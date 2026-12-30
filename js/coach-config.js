// URL pública da API do treinador. Vazia = indisponível. Não é segredo.
// Em localhost o app fala com a API local; em produção preencha a URL do segundo serviço Railway.
function localCoachApiUrl() {
  try {
    const host = globalThis.location?.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "http://localhost:8787";
  } catch {
    // Sem location (teste ou leitura fora do navegador).
  }
  return "";
}

export const coachApiUrl = localCoachApiUrl();

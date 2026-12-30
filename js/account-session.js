export const SESSION_MESSAGES = {
  listFailed: "Não foi possível carregar as partidas da conta. Tente de novo.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  unavailable: "O serviço de contas está indisponível.",
};

const SAFE_MESSAGES = new Set(Object.values(SESSION_MESSAGES));

function failMessage(result) {
  const text = typeof result?.message === "string" ? result.message.trim() : "";
  return SAFE_MESSAGES.has(text) ? text : SESSION_MESSAGES.listFailed;
}

export function gamesGateCopy(status) {
  if (status === "signed-out") {
    return {
      title: "Entre na conta para ver as partidas",
      body: "Importar, sincronizar e revisar partidas exige conta conectada. Estudos e Como funciona continuam abertos.",
      href: "#/conta",
      link: "Entrar na conta",
    };
  }
  if (status === "loading") {
    return { title: "Carregando as partidas da conta…", body: "" };
  }
  if (status === "error") {
    return {
      title: "Não foi possível carregar as partidas.",
      body: "Tente de novo.",
      retry: true,
    };
  }
  if (status === "empty") {
    return {
      title: "Nenhuma partida nesta conta",
      body: "Sincronize o Chess.com ou importe um PGN em Dados.",
      href: "#/dados",
      link: "Abrir Dados",
    };
  }
  return null;
}

export function gamesGateHtml(status, escapeHtml) {
  const copy = gamesGateCopy(status);
  if (!copy || typeof escapeHtml !== "function") return "";
  const body = copy.body ? `<p>${escapeHtml(copy.body)}</p>` : "";
  const link = copy.href
    ? `<div class="home-empty-actions"><a class="btn" href="${escapeHtml(copy.href)}">${escapeHtml(copy.link)}</a></div>`
    : "";
  const retry = copy.retry
    ? `<div class="home-empty-actions"><button type="button" class="primary" data-retry-games="1">Tentar de novo</button></div>`
    : "";
  return `<div class="home-empty">${copy.title ? `<h2>${escapeHtml(copy.title)}</h2>` : ""}${body}${link}${retry}</div>`;
}

export function gamesViewState({ session, loading, error, games } = {}) {
  const userId = typeof session?.userId === "string" ? session.userId.trim() : "";
  if (!userId) return "signed-out";
  if (loading) return "loading";
  if (error) return "error";
  if (!Array.isArray(games) || games.length === 0) return "empty";
  return "ready";
}

function asUserId(session) {
  return typeof session?.userId === "string" ? session.userId.trim() : "";
}

export function createAccountSession(deps = {}) {
  const listGames = typeof deps.listGames === "function" ? deps.listGames : null;
  const getAnalyses = typeof deps.getAnalyses === "function" ? deps.getAnalyses : () => ({});
  const attachLocalAnalyses =
    typeof deps.attachLocalAnalyses === "function" ? deps.attachLocalAnalyses : (games) => (Array.isArray(games) ? games : []);

  let userId = "";
  let games = [];
  let loading = false;
  let error = "";
  let loadSeq = 0;
  const listeners = new Set();

  function statusOf() {
    return gamesViewState({
      session: userId ? { userId } : null,
      loading,
      error,
      games,
    });
  }

  function snapshot() {
    return {
      userId,
      games,
      loading,
      error,
      status: statusOf(),
    };
  }

  function emit() {
    const current = snapshot();
    for (const listener of listeners) {
      try {
        listener(current);
      } catch {
        /* ignora */
      }
    }
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function clear() {
    loadSeq += 1;
    userId = "";
    games = [];
    loading = false;
    error = "";
    emit();
    return snapshot();
  }

  async function load(session) {
    const nextUserId = asUserId(session);
    if (!nextUserId) return clear();
    if (!listGames) {
      userId = nextUserId;
      games = [];
      loading = false;
      error = SESSION_MESSAGES.listFailed;
      emit();
      return snapshot();
    }

    const seq = ++loadSeq;
    userId = nextUserId;
    loading = true;
    error = "";
    games = [];
    emit();

    try {
      const result = await listGames();
      if (seq !== loadSeq) return snapshot();
      if (!result || result.ok === false) {
        loading = false;
        error = failMessage(result);
        games = [];
        emit();
        return snapshot();
      }
      const listed = Array.isArray(result.games) ? result.games : [];
      games = attachLocalAnalyses(listed, getAnalyses());
      loading = false;
      error = "";
      emit();
      return snapshot();
    } catch {
      if (seq !== loadSeq) return snapshot();
      loading = false;
      error = SESSION_MESSAGES.listFailed;
      games = [];
      emit();
      return snapshot();
    }
  }

  function retry() {
    if (!userId) return Promise.resolve(snapshot());
    return load({ userId });
  }

  function knownFingerprints() {
    const set = new Set();
    for (const game of games) {
      const fingerprint = typeof game?.fingerprint === "string" ? game.fingerprint.trim() : "";
      if (fingerprint) set.add(fingerprint);
    }
    return set;
  }

  function addGames(newGames) {
    if (!userId) return snapshot();
    const incoming = Array.isArray(newGames) ? newGames : [];
    if (!incoming.length) return snapshot();
    games = attachLocalAnalyses(incoming, getAnalyses()).concat(games);
    emit();
    return snapshot();
  }

  return {
    load,
    retry,
    clear,
    addGames,
    knownFingerprints,
    subscribe,
    games: () => games,
    status: () => statusOf(),
    errorMessage: () => error,
    userId: () => userId,
  };
}

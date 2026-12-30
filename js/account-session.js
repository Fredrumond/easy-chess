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

function emptyPrefs() {
  return {
    nick: "",
    lastChessComSyncAt: null,
    compareMoveCount: 10,
    compareLockstep: true,
  };
}

function asPrefs(value) {
  const src = value && typeof value === "object" ? value : {};
  const count = Number(src.compareMoveCount);
  return {
    nick: typeof src.nick === "string" ? src.nick.trim() : "",
    lastChessComSyncAt: typeof src.lastChessComSyncAt === "string" ? src.lastChessComSyncAt : null,
    compareMoveCount: Number.isInteger(count) && count > 0 ? count : 10,
    compareLockstep: src.compareLockstep !== false,
  };
}

export function gamesGateCopy(status) {
  if (status === "signed-out") {
    return {
      title: "Entre na conta para ver as partidas",
      body: "Importar, sincronizar e revisar partidas exige conta conectada. Ver estudos também. Como funciona continua aberto.",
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
  if (Array.isArray(games) && games.length > 0) return "ready";
  if (loading) return "loading";
  if (error) return "error";
  return "empty";
}

function asUserId(session) {
  return typeof session?.userId === "string" ? session.userId.trim() : "";
}

export async function persistGameAnalysis(game, saveGameAnalysis) {
  const fingerprint = typeof game?.fingerprint === "string" ? game.fingerprint.trim() : "";
  if (typeof saveGameAnalysis !== "function") {
    return { ok: false, message: SESSION_MESSAGES.unavailable };
  }
  if (!fingerprint) {
    return { ok: false, message: SESSION_MESSAGES.listFailed };
  }
  return saveGameAnalysis({
    fingerprint,
    engine: game?.engine,
    orientation: game?.orientation ?? null,
  });
}

export function createAccountSession(deps = {}) {
  const listGames = typeof deps.listGames === "function" ? deps.listGames : null;
  const getPrefs = typeof deps.getPrefs === "function" ? deps.getPrefs : null;
  const upsertPrefs = typeof deps.upsertPrefs === "function" ? deps.upsertPrefs : null;

  let userId = "";
  let games = [];
  let prefs = emptyPrefs();
  let loading = false;
  let error = "";
  let prefsError = "";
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
      prefs,
      loading,
      error,
      prefsError,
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
    prefs = emptyPrefs();
    loading = false;
    error = "";
    prefsError = "";
    emit();
    return snapshot();
  }

  async function load(session, options = {}) {
    const nextUserId = asUserId(session);
    if (!nextUserId) return clear();
    const force = options.force === true;
    if (!force && userId === nextUserId) return snapshot();
    if (!listGames) {
      userId = nextUserId;
      games = [];
      prefs = emptyPrefs();
      loading = false;
      error = SESSION_MESSAGES.listFailed;
      emit();
      return snapshot();
    }

    const seq = ++loadSeq;
    const switching = userId !== nextUserId;
    userId = nextUserId;
    loading = true;
    error = "";
    prefsError = "";
    if (switching) {
      games = [];
      prefs = emptyPrefs();
    }
    emit();

    try {
      const [listedOutcome, prefsOutcome] = await Promise.allSettled([
        listGames(),
        getPrefs ? getPrefs() : Promise.resolve({ ok: true, prefs: emptyPrefs() }),
      ]);
      if (seq !== loadSeq) return snapshot();
      const prefsResult = prefsOutcome.status === "fulfilled" ? prefsOutcome.value : null;
      if (prefsResult?.ok && prefsResult.prefs) {
        prefs = asPrefs(prefsResult.prefs);
        prefsError = "";
      } else {
        const text = typeof prefsResult?.message === "string" ? prefsResult.message.trim() : "";
        prefsError = text || SESSION_MESSAGES.unavailable;
      }
      if (listedOutcome.status !== "fulfilled" || !listedOutcome.value || listedOutcome.value.ok === false) {
        loading = false;
        error =
          listedOutcome.status !== "fulfilled"
            ? SESSION_MESSAGES.listFailed
            : failMessage(listedOutcome.value);
        games = [];
        emit();
        return snapshot();
      }
      games = Array.isArray(listedOutcome.value.games) ? listedOutcome.value.games : [];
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
    return load({ userId }, { force: true });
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
    games = incoming.concat(games);
    emit();
    return snapshot();
  }

  async function savePrefs(partial) {
    if (partial && typeof partial === "object") {
      prefs = asPrefs({ ...prefs, ...partial });
    }
    if (!userId || typeof upsertPrefs !== "function") {
      return { ok: false, message: SESSION_MESSAGES.unavailable, prefs };
    }
    const result = await upsertPrefs(prefs);
    if (!result?.ok) {
      const text = typeof result?.message === "string" ? result.message.trim() : "";
      return {
        ok: false,
        message: text || SESSION_MESSAGES.unavailable,
        prefs,
      };
    }
    if (result.prefs) prefs = asPrefs(result.prefs);
    emit();
    return { ok: true, prefs };
  }

  return {
    load,
    retry,
    clear,
    addGames,
    savePrefs,
    knownFingerprints,
    subscribe,
    games: () => games,
    prefs: () => prefs,
    status: () => statusOf(),
    errorMessage: () => error,
    userId: () => userId,
  };
}

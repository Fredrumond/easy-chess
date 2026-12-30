import { deleteStudy, listStudies, replaceStudies } from "./studies.js?v=20261230";

export const STUDIES_MESSAGES = {
  listFailed: "Não foi possível carregar os estudos da conta. Tente de novo.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  unavailable: "O serviço de contas está indisponível.",
};

const SAFE_MESSAGES = new Set(Object.values(STUDIES_MESSAGES));

function failMessage(result) {
  const text = typeof result?.message === "string" ? result.message.trim() : "";
  return SAFE_MESSAGES.has(text) ? text : STUDIES_MESSAGES.listFailed;
}

function asUserId(session) {
  return typeof session?.userId === "string" ? session.userId.trim() : "";
}

export function studiesViewState({ session, loading, error, studies } = {}) {
  const userId = typeof session?.userId === "string" ? session.userId.trim() : "";
  if (!userId) return "signed-out";
  if (Array.isArray(studies) && studies.length > 0) return "ready";
  if (loading) return "loading";
  if (error) return "error";
  return "empty";
}

export function studiesGateCopy(status) {
  if (status === "signed-out") {
    return {
      title: "Entre na conta para ver os estudos",
      body: "Ver, criar e editar estudos exige conta conectada. Como funciona continua aberto.",
      href: "#/conta",
      link: "Entrar na conta",
    };
  }
  if (status === "loading") {
    return { title: "Carregando os estudos da conta…", body: "" };
  }
  if (status === "error") {
    return {
      title: "Não foi possível carregar os estudos.",
      body: "Tente de novo.",
      retry: true,
    };
  }
  if (status === "empty") {
    return {
      title: "Nenhum estudo nesta conta",
      body: "No explorador, vá até a posição que você quer estudar e clique em Estudar daqui.",
      href: "#/explorador",
      link: "Abrir explorador",
    };
  }
  return null;
}

export function studiesGateHtml(status, escapeHtml) {
  const copy = studiesGateCopy(status);
  if (!copy || typeof escapeHtml !== "function") return "";
  const body = copy.body ? `<p>${escapeHtml(copy.body)}</p>` : "";
  const link = copy.href
    ? `<div class="home-empty-actions"><a class="btn" href="${escapeHtml(copy.href)}">${escapeHtml(copy.link)}</a></div>`
    : "";
  const retry = copy.retry
    ? `<div class="home-empty-actions"><button type="button" class="primary" data-retry-studies="1">Tentar de novo</button></div>`
    : "";
  return `<div class="home-empty">${copy.title ? `<h2>${escapeHtml(copy.title)}</h2>` : ""}${body}${link}${retry}</div>`;
}

export function createAccountStudies(deps = {}) {
  const listRemote = typeof deps.listStudies === "function" ? deps.listStudies : null;
  const upsertStudy = typeof deps.upsertStudy === "function" ? deps.upsertStudy : null;
  const deleteRemote = typeof deps.deleteStudy === "function" ? deps.deleteStudy : null;

  let userId = "";
  let loading = false;
  let error = "";
  let saveError = "";
  let saving = false;
  let loadSeq = 0;
  const listeners = new Set();

  function statusOf() {
    return studiesViewState({
      session: userId ? { userId } : null,
      loading,
      error,
      studies: listStudies(),
    });
  }

  function snapshot() {
    return {
      userId,
      studies: listStudies(),
      loading,
      error,
      saveError,
      saving,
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
    loading = false;
    error = "";
    saveError = "";
    saving = false;
    replaceStudies([]);
    emit();
    return snapshot();
  }

  async function load(session, options = {}) {
    const nextUserId = asUserId(session);
    if (!nextUserId) return clear();
    const force = options.force === true;
    if (!force && userId === nextUserId) return snapshot();
    if (!listRemote) {
      userId = nextUserId;
      replaceStudies([]);
      loading = false;
      error = STUDIES_MESSAGES.listFailed;
      emit();
      return snapshot();
    }

    const seq = ++loadSeq;
    const switching = userId !== nextUserId;
    userId = nextUserId;
    loading = true;
    error = "";
    saveError = "";
    if (switching) replaceStudies([]);
    emit();

    try {
      const result = await listRemote();
      if (seq !== loadSeq) return snapshot();
      if (!result || result.ok === false) {
        loading = false;
        error = failMessage(result);
        replaceStudies([]);
        emit();
        return snapshot();
      }
      replaceStudies(Array.isArray(result.studies) ? result.studies : []);
      loading = false;
      error = "";
      emit();
      return snapshot();
    } catch {
      if (seq !== loadSeq) return snapshot();
      loading = false;
      error = STUDIES_MESSAGES.listFailed;
      replaceStudies([]);
      emit();
      return snapshot();
    }
  }

  function retry() {
    if (!userId) return Promise.resolve(snapshot());
    return load({ userId }, { force: true });
  }

  async function persistStudy(study) {
    if (!userId || typeof upsertStudy !== "function") {
      return { ok: false, message: STUDIES_MESSAGES.unavailable };
    }
    saving = true;
    saveError = "";
    const result = await upsertStudy(study);
    saving = false;
    if (!result?.ok) {
      const text = typeof result?.message === "string" ? result.message.trim() : "";
      saveError = text || STUDIES_MESSAGES.unavailable;
      return { ok: false, message: saveError };
    }
    saveError = "";
    if (result.study && result.study.id && study && study.id !== result.study.id) {
      const current = listStudies().map((item) => (item.id === study.id ? result.study : item));
      replaceStudies(current);
      emit();
    }
    return { ok: true, study: result.study || study };
  }

  async function persistDelete(id) {
    const key = typeof id === "string" ? id.trim() : "";
    const snapshotStudy = listStudies().find((item) => item.id === key) || null;
    deleteStudy(key);
    emit();
    if (!userId || typeof deleteRemote !== "function") {
      if (snapshotStudy) replaceStudies(listStudies().concat(snapshotStudy));
      emit();
      return { ok: false, message: STUDIES_MESSAGES.unavailable };
    }
    saving = true;
    saveError = "";
    const result = await deleteRemote(key);
    saving = false;
    if (!result?.ok) {
      if (snapshotStudy) replaceStudies(listStudies().concat(snapshotStudy));
      const text = typeof result?.message === "string" ? result.message.trim() : "";
      saveError = text || STUDIES_MESSAGES.unavailable;
      emit();
      return { ok: false, message: saveError };
    }
    saveError = "";
    emit();
    return { ok: true };
  }

  return {
    load,
    retry,
    clear,
    persistStudy,
    persistDelete,
    subscribe,
    studies: () => listStudies(),
    status: () => statusOf(),
    errorMessage: () => error,
    saveError: () => saveError,
    saving: () => saving,
    userId: () => userId,
  };
}

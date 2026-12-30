export const AUTH_MESSAGES = {
  unavailable: "O serviço de contas está indisponível.",
  connection: "Sem conexão. Verifique a internet e tente de novo.",
  invalidCredentials: "E-mail ou senha incorretos.",
  invalidEmail: "Informe um e-mail válido.",
  weakPassword: "A senha é fraca demais. Use uma senha mais forte.",
  emailTaken: "Este e-mail já está cadastrado.",
  emailNotConfirmed: "Confirme o e-mail desta conta antes de entrar.",
  generic: "Não foi possível concluir. Tente de novo.",
};

function asText(value) {
  return value == null ? "" : String(value);
}

function jwtRole(key) {
  const parts = String(key || "").split(".");
  if (parts.length !== 3) return "";
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + (base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4)));
    const payload = JSON.parse(atob(padded));
    return asText(payload?.role).toLowerCase();
  } catch {
    return "";
  }
}

export function isPublicClientKey(key) {
  const value = asText(key).trim();
  if (!value) return false;
  if (/^sb_secret_/i.test(value)) return false;
  const role = jwtRole(value);
  if (role && role !== "anon") return false;
  return true;
}

const CLIENT_OPTIONS = {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
};

function isNetworkError(error) {
  if (!error) return false;
  if (error instanceof TypeError) return true;
  const name = asText(error.name);
  if (name === "TypeError" || name === "NetworkError") return true;
  const message = asText(error.message);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(message);
}

export function mapAuthError(error) {
  if (isNetworkError(error)) return AUTH_MESSAGES.connection;

  const code = asText(error?.code).toLowerCase();
  const message = asText(error?.message);

  if (code === "invalid_credentials" || code === "invalid_login_credentials" || /invalid login credentials/i.test(message)) {
    return AUTH_MESSAGES.invalidCredentials;
  }
  if (code === "email_not_confirmed" || /email not confirmed/i.test(message)) {
    return AUTH_MESSAGES.emailNotConfirmed;
  }
  if (code === "weak_password" || /password should be at least|weak password|password is known to be weak/i.test(message)) {
    return AUTH_MESSAGES.weakPassword;
  }
  if (
    code === "email_address_invalid" ||
    code === "invalid_email" ||
    ((code === "validation_failed") && /email/i.test(message)) ||
    /unable to validate email|invalid email|email.*invalid|invalid.*email/i.test(message)
  ) {
    return AUTH_MESSAGES.invalidEmail;
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    /already registered|already been registered|user already exists|email.*already/i.test(message)
  ) {
    return AUTH_MESSAGES.emailTaken;
  }

  return AUTH_MESSAGES.generic;
}

function sessionFrom(raw) {
  const email = raw?.user?.email;
  if (typeof email !== "string" || !email.trim()) return null;
  const userId = asText(raw?.user?.id).trim();
  const next = { email: email.trim() };
  if (userId) next.userId = userId;
  return next;
}

function sessionFromData(data) {
  return sessionFrom(data?.session);
}

function fail(message) {
  return { ok: false, message };
}

function ok(session) {
  return { ok: true, session };
}

export function createAuth(deps = {}) {
  const supabaseUrl = typeof deps.supabaseUrl === "string" ? deps.supabaseUrl.trim() : "";
  const supabasePublishableKey =
    typeof deps.supabasePublishableKey === "string"
      ? deps.supabasePublishableKey.trim()
      : typeof deps.supabaseAnonKey === "string"
        ? deps.supabaseAnonKey.trim()
        : "";
  const createClient = deps.createClient;

  let client = null;
  if (typeof createClient === "function" && supabaseUrl && isPublicClientKey(supabasePublishableKey)) {
    try {
      client = createClient(supabaseUrl, supabasePublishableKey, CLIENT_OPTIONS) || null;
    } catch {
      client = null;
    }
  }

  let session = null;
  const listeners = new Set();

  function emit() {
    listeners.forEach((listener) => {
      try {
        listener(session);
      } catch {
        /* o listener não pode derrubar o auth */
      }
    });
  }

  function setSession(next) {
    const prevEmail = session?.email ?? null;
    const prevUserId = session?.userId ?? null;
    const email = next?.email ?? null;
    const userId = next?.userId ?? null;
    session = next;
    if (prevEmail !== email || prevUserId !== userId) emit();
  }

  function isConfigured() {
    return Boolean(client && client.auth);
  }

  function getClient() {
    return client;
  }

  function getSession() {
    return session;
  }

  async function getAccessToken() {
    if (!isConfigured()) return "";
    try {
      const result = await client.auth.getSession();
      const token = result?.data?.session?.access_token;
      return typeof token === "string" ? token.trim() : "";
    } catch {
      return "";
    }
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    try {
      listener(session);
    } catch {
      /* ignora */
    }
    return () => listeners.delete(listener);
  }

  async function start() {
    if (!isConfigured()) return;
    try {
      const result = await client.auth.getSession();
      session = result?.error ? null : sessionFrom(result?.data?.session);
    } catch {
      session = null;
    }
    if (typeof client.auth.onAuthStateChange === "function") {
      try {
        client.auth.onAuthStateChange((_event, raw) => {
          setSession(sessionFrom(raw));
        });
      } catch {
        /* ignora */
      }
    }
    emit();
  }

  async function signUp({ email, password } = {}) {
    if (!isConfigured()) return fail(AUTH_MESSAGES.unavailable);
    try {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) return fail(mapAuthError(error));
      setSession(sessionFromData(data));
      return ok(session);
    } catch (err) {
      return fail(mapAuthError(err));
    }
  }

  async function signIn({ email, password } = {}) {
    if (!isConfigured()) return fail(AUTH_MESSAGES.unavailable);
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) return fail(mapAuthError(error));
      setSession(sessionFromData(data));
      return ok(session);
    } catch (err) {
      return fail(mapAuthError(err));
    }
  }

  async function signOut() {
    if (!isConfigured()) return fail(AUTH_MESSAGES.unavailable);
    try {
      const { error } = await client.auth.signOut();
      if (error) return fail(mapAuthError(error));
      setSession(null);
      return ok(null);
    } catch (err) {
      return fail(mapAuthError(err));
    }
  }

  return {
    isConfigured,
    getClient,
    getSession,
    getAccessToken,
    signUp,
    signIn,
    signOut,
    subscribe,
    start,
  };
}

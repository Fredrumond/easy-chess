import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AUTH_MESSAGES, createAuth, isPublicClientKey, mapAuthError } from "../js/auth.js";

const EMAIL = "ana@example.com";
const PASSWORD = "segredo-forte-123";

const USER_ID = "11111111-1111-1111-1111-111111111111";

function sessionOf(email, id = USER_ID) {
  return { user: { email, id } };
}

function fakeJwt(role) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({ role })}.sig`;
}

function createClientStub(authOverrides = {}, onCreate) {
  return function createClient(url, key, options) {
    if (typeof onCreate === "function") onCreate({ url, key, options });
    return {
      auth: {
        async getSession() {
          return { data: { session: null }, error: null };
        },
        async signUp() {
          return { data: { user: null, session: null }, error: null };
        },
        async signInWithPassword() {
          return { data: { session: null }, error: null };
        },
        async signOut() {
          return { error: null };
        },
        ...authOverrides,
      },
    };
  };
}

function configured(authOverrides = {}) {
  return createAuth({
    supabaseUrl: "https://example.supabase.co",
    supabasePublishableKey: "sb_publishable_test",
    createClient: createClientStub(authOverrides),
  });
}

function assertNoSecret(result, secret = PASSWORD) {
  assert.equal(Object.hasOwn(result, "password"), false);
  assert.equal(JSON.stringify(result).includes(secret), false);
  if (typeof result.message === "string") {
    assert.equal(result.message.includes(secret), false);
  }
}

describe("createAuth sem configuração", () => {
  it("createClient ausente deixa o app como visitante", async () => {
    const auth = createAuth({
      supabaseUrl: "https://example.supabase.co",
      supabasePublishableKey: "sb_publishable_test",
    });
    assert.equal(auth.isConfigured(), false);
    assert.equal(auth.getClient(), null);
    await assert.doesNotReject(() => auth.start());
    assert.equal(auth.getSession(), null);
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.match(result.message, /indisponível|conexão/i);
    assertNoSecret(result);
  });

  it("URL ou chave vazias não configuram o cliente", async () => {
    const auth = createAuth({
      supabaseUrl: "  ",
      supabasePublishableKey: "",
      createClient: createClientStub(),
    });
    assert.equal(auth.isConfigured(), false);
    await assert.doesNotReject(() => auth.start());
    assert.equal(auth.getSession(), null);
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.match(result.message, /indisponível|conexão/i);
    assertNoSecret(result);
  });
});

describe("signUp e signIn com cliente mockado", () => {
  it("cadastro bem-sucedido preenche o e-mail da sessão", async () => {
    const auth = configured({
      async signUp({ email }) {
        return { data: { user: { email }, session: sessionOf(email) }, error: null };
      },
    });
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, true);
    assert.equal(auth.getSession()?.email, EMAIL);
    assert.equal(auth.getSession()?.userId, USER_ID);
    assert.notEqual(auth.getSession()?.email, PASSWORD);
    assertNoSecret(result);
  });

  it("cadastro com usuário e sem sessão não cria sessão fantasma", async () => {
    const auth = configured({
      async signUp({ email }) {
        return { data: { user: { email }, session: null }, error: null };
      },
    });
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, true);
    assert.equal(result.session, null);
    assert.equal(auth.getSession(), null);
    assertNoSecret(result);
  });

  it("e-mail não confirmado devolve mensagem em português", async () => {
    const auth = configured({
      async signInWithPassword() {
        return { data: { session: null }, error: { code: "email_not_confirmed", message: "Email not confirmed" } };
      },
    });
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.emailNotConfirmed);
    assert.equal(auth.getSession(), null);
    assertNoSecret(result);
  });

  it("senha fraca devolve mensagem em português", async () => {
    const auth = configured({
      async signUp() {
        return { data: { user: null, session: null }, error: { code: "weak_password", message: "Password is too weak" } };
      },
    });
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.weakPassword);
    assertNoSecret(result);
  });

  it("e-mail inválido devolve mensagem em português", async () => {
    const auth = configured({
      async signUp() {
        return { data: { user: null, session: null }, error: { code: "email_address_invalid", message: "Unable to validate email address: invalid format" } };
      },
    });
    const result = await auth.signUp({ email: "nao-e-email", password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.invalidEmail);
    assertNoSecret(result);
  });

  it("credencial inválida devolve mensagem de credencial", async () => {
    const auth = configured({
      async signInWithPassword() {
        return { data: { session: null }, error: { code: "invalid_credentials", message: "Invalid login credentials" } };
      },
    });
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.invalidCredentials);
    assert.equal(auth.getSession(), null);
    assertNoSecret(result);
  });

  it("e-mail já cadastrado devolve mensagem correspondente", async () => {
    const auth = configured({
      async signUp() {
        return { data: { user: null, session: null }, error: { code: "user_already_exists", message: "User already registered" } };
      },
    });
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.emailTaken);
    assertNoSecret(result);
  });

  it("falha de rede devolve mensagem de conexão", async () => {
    const auth = configured({
      async signInWithPassword() {
        throw new TypeError("Failed to fetch");
      },
    });
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.connection);
    assertNoSecret(result);
  });

  it("outro erro devolve mensagem genérica sem ecoar a senha", async () => {
    const auth = configured({
      async signInWithPassword() {
        return { data: { session: null }, error: { code: "unexpected_failure", message: `boom ${PASSWORD}` } };
      },
    });
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.generic);
    assertNoSecret(result);
  });

  it("cadastro sem id no usuário omite userId", async () => {
    const auth = configured({
      async signUp({ email }) {
        return { data: { user: { email }, session: { user: { email } } }, error: null };
      },
    });
    const result = await auth.signUp({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, true);
    assert.equal(auth.getSession()?.email, EMAIL);
    assert.equal(Object.hasOwn(auth.getSession(), "userId"), false);
    assertNoSecret(result);
  });

  it("entrar e sair atualizam a sessão", async () => {
    const auth = configured({
      async signInWithPassword({ email }) {
        return { data: { session: sessionOf(email) }, error: null };
      },
      async signOut() {
        return { error: null };
      },
    });
    const signedIn = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(signedIn.ok, true);
    assert.equal(auth.getSession()?.email, EMAIL);
    const signedOut = await auth.signOut();
    assert.equal(signedOut.ok, true);
    assert.equal(auth.getSession(), null);
    assertNoSecret(signedIn);
    assertNoSecret(signedOut);
  });
});

describe("subscribe e start", () => {
  it("chama o listener na inscrição e de novo após o login", async () => {
    const auth = configured({
      async signInWithPassword({ email }) {
        return { data: { session: sessionOf(email) }, error: null };
      },
    });
    const seen = [];
    auth.subscribe((current) => seen.push(current));
    assert.equal(seen.length, 1);
    assert.equal(seen[0], null);
    await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(seen.length, 2);
    assert.equal(seen[1]?.email, EMAIL);
  });

  it("getAccessToken lê o JWT do cliente e a sessão pública não leva token", async () => {
    const TOKEN = "jwt-access-test";
    const auth = configured({
      async getSession() {
        return {
          data: {
            session: {
              access_token: TOKEN,
              user: { email: EMAIL, id: USER_ID },
            },
          },
          error: null,
        };
      },
    });
    await auth.start();
    assert.equal(auth.getSession()?.email, EMAIL);
    assert.equal(auth.getSession()?.userId, USER_ID);
    assert.equal(Object.hasOwn(auth.getSession(), "access_token"), false);
    assert.equal(Object.hasOwn(auth.getSession(), "token"), false);
    assert.equal(await auth.getAccessToken(), TOKEN);
  });

  it("TOKEN_REFRESHED da mesma conta não notifica de novo", async () => {
    let onChange = null;
    const auth = configured({
      async getSession() {
        return { data: { session: sessionOf(EMAIL) }, error: null };
      },
      onAuthStateChange(cb) {
        onChange = cb;
      },
    });
    const seen = [];
    auth.subscribe((current) => seen.push(current?.userId ?? null));
    await auth.start();
    const afterStart = seen.length;
    assert.equal(seen[afterStart - 1], USER_ID);
    onChange("TOKEN_REFRESHED", sessionOf(EMAIL));
    onChange("INITIAL_SESSION", sessionOf(EMAIL));
    assert.equal(seen.length, afterStart);
    onChange("SIGNED_OUT", null);
    assert.equal(seen[seen.length - 1], null);
  });

  it("start restaura sessão persistida e não lança se getSession rejeitar", async () => {
    const restored = configured({
      async getSession() {
        return { data: { session: sessionOf(EMAIL) }, error: null };
      },
    });
    await restored.start();
    assert.equal(restored.getSession()?.email, EMAIL);

    const broken = configured({
      async getSession() {
        throw new Error("offline");
      },
    });
    await assert.doesNotReject(() => broken.start());
    assert.equal(broken.getSession(), null);
  });
});

describe("chave pública e opções do cliente", () => {
  it("aceita chave publicável e a anon legada, e recusa chave secreta", () => {
    assert.equal(isPublicClientKey("sb_publishable_test"), true);
    assert.equal(isPublicClientKey(fakeJwt("anon")), true);
    assert.equal(isPublicClientKey("sb_secret_test"), false);
    assert.equal(isPublicClientKey(fakeJwt("service_role")), false);
    assert.equal(isPublicClientKey(""), false);
  });

  it("não configura o cliente com chave secreta", async () => {
    const auth = createAuth({
      supabaseUrl: "https://example.supabase.co",
      supabasePublishableKey: fakeJwt("service_role"),
      createClient: createClientStub(),
    });
    assert.equal(auth.isConfigured(), false);
    assert.equal(auth.getClient(), null);
    const result = await auth.signIn({ email: EMAIL, password: PASSWORD });
    assert.equal(result.ok, false);
    assert.equal(result.message, AUTH_MESSAGES.unavailable);
    assertNoSecret(result);
  });

  it("cria o cliente com PKCE, sessão persistida e sem ler token da URL", () => {
    let seen = null;
    const auth = createAuth({
      supabaseUrl: "https://example.supabase.co",
      supabasePublishableKey: "sb_publishable_test",
      createClient: createClientStub({}, (args) => {
        seen = args;
      }),
    });
    assert.equal(auth.isConfigured(), true);
    assert.equal(auth.getClient() == null, false);
    assert.equal(seen?.options?.auth?.persistSession, true);
    assert.equal(seen?.options?.auth?.autoRefreshToken, true);
    assert.equal(seen?.options?.auth?.detectSessionInUrl, false);
    assert.equal(seen?.options?.auth?.flowType, "pkce");
  });
});

describe("mapAuthError", () => {
  it("cobre os códigos desta fatia em português", () => {
    assert.equal(mapAuthError({ code: "invalid_credentials" }), AUTH_MESSAGES.invalidCredentials);
    assert.equal(mapAuthError({ code: "weak_password" }), AUTH_MESSAGES.weakPassword);
    assert.equal(mapAuthError({ code: "email_address_invalid" }), AUTH_MESSAGES.invalidEmail);
    assert.equal(mapAuthError({ message: "Unable to validate email address: invalid format" }), AUTH_MESSAGES.invalidEmail);
    assert.equal(mapAuthError({ code: "user_already_exists" }), AUTH_MESSAGES.emailTaken);
    assert.equal(mapAuthError({ message: "User already registered" }), AUTH_MESSAGES.emailTaken);
    assert.equal(mapAuthError({ code: "email_not_confirmed" }), AUTH_MESSAGES.emailNotConfirmed);
    assert.equal(mapAuthError({ message: "Email not confirmed" }), AUTH_MESSAGES.emailNotConfirmed);
    assert.equal(mapAuthError(new TypeError("Failed to fetch")), AUTH_MESSAGES.connection);
    assert.equal(mapAuthError({ code: "something_else", message: PASSWORD }), AUTH_MESSAGES.generic);
    assert.equal(mapAuthError({ code: "something_else", message: PASSWORD }).includes(PASSWORD), false);
  });
});

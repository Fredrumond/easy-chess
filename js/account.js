export const ACCOUNT_CONTACT = {
  label: "issues do GitHub",
  href: "https://github.com/Fredrumond/easy-chess/issues/new",
};

export const PRIVACY_TEXT =
  "Usamos o seu e-mail só para identificar a conta no Easy Chess. Com a conta conectada, as partidas ficam na conta e acompanham você em outro dispositivo. Nesta versão entram as sincronizadas com o Chess.com; outras origens vêm depois. Estudos e análises do motor continuam neste navegador. Para excluir a conta, peça pelo canal de contato indicado nesta tela.";

export const VISITOR_INTRO =
  "O login é opcional. Nenhuma tela exige conta. Com a conta conectada, as partidas ficam na conta e acompanham você em outro dispositivo. Nesta versão entram as sincronizadas com o Chess.com; outras origens vêm depois. Estudos e análises do motor continuam neste navegador.";

export const SIGNED_IN_NOTE =
  "Sair não apaga as partidas nem os estudos deste navegador. As partidas da conta continuam na conta.";

const EMPTY_FIELDS = "Preencha e-mail e senha.";
const INVALID_EMAIL = "Informe um e-mail válido.";
const WEAK_PASSWORD = "A senha é fraca demais. Use uma senha mais forte.";
const UNAVAILABLE = "O serviço de contas está indisponível.";
const CREATED_WITHOUT_SESSION =
  "A conta foi criada, mas você não entrou. Confirme o e-mail se o serviço pedir, e tente entrar.";
const GENERIC = "Não foi possível concluir. Tente de novo.";
const MIN_PASSWORD = 8;

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function createAccountPage(deps) {
  const { auth, escapeHtml, showToast } = deps;
  const root = document.getElementById("account-root");
  let message = "";
  let busy = false;
  let lastEmail = "";

  function contactLink() {
    return `<a href="${escapeHtml(ACCOUNT_CONTACT.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ACCOUNT_CONTACT.label)}</a>`;
  }

  function helpHtml() {
    return `
      <div class="panel">
        <div class="panel-row">
          <div>
            <h3>Esqueci a senha</h3>
            <p class="account-help">Não enviamos e-mail de recuperação nesta versão. Peça uma nova senha em ${contactLink()}.</p>
          </div>
        </div>
        <div class="panel-row">
          <div>
            <h3>Excluir conta</h3>
            <p class="account-help">Para apagar a conta, peça em ${contactLink()}.</p>
          </div>
        </div>
      </div>
      <p class="account-privacy">${escapeHtml(PRIVACY_TEXT)}</p>`;
  }

  function messageHtml() {
    if (!message) return "";
    return `<p class="account-msg" role="alert">${escapeHtml(message)}</p>`;
  }

  function unavailableHtml() {
    return `
      <h1 class="page-title">Conta</h1>
      <div class="panel">
        <div class="panel-row">
          <div>
            <h3>Serviço indisponível</h3>
            <p>${escapeHtml(UNAVAILABLE)}</p>
            <p>O restante do app continua funcionando como visitante.</p>
          </div>
        </div>
      </div>
      ${helpHtml()}`;
  }

  function visitorHtml() {
    const emailValue = escapeHtml(lastEmail);
    const disabled = busy ? "disabled" : "";
    return `
      <h1 class="page-title">Conta</h1>
      <p>${escapeHtml(VISITOR_INTRO)}</p>
      ${messageHtml()}
      <h2 class="panel-label">Criar conta</h2>
      <form class="panel account-form" data-account-form="sign-up" novalidate>
        <label>
          E-mail
          <input class="field" type="email" name="email" autocomplete="email" value="${emailValue}" ${disabled} />
        </label>
        <label>
          Senha
          <input class="field" type="password" name="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" ${disabled} />
        </label>
        <button type="submit" class="primary" ${disabled}>Criar conta</button>
      </form>
      <h2 class="panel-label">Entrar</h2>
      <form class="panel account-form" data-account-form="sign-in" novalidate>
        <label>
          E-mail
          <input class="field" type="email" name="email" autocomplete="username" value="${emailValue}" ${disabled} />
        </label>
        <label>
          Senha
          <input class="field" type="password" name="password" autocomplete="current-password" ${disabled} />
        </label>
        <button type="submit" class="primary" ${disabled}>Entrar</button>
      </form>
      ${helpHtml()}`;
  }

  function signedInHtml(session) {
    const disabled = busy ? "disabled" : "";
    return `
      <h1 class="page-title">Conta</h1>
      ${messageHtml()}
      <div class="panel">
        <div class="panel-row">
          <div>
            <h3>Conectado</h3>
            <p>Conta ativa: <strong class="account-email">${escapeHtml(session.email)}</strong></p>
            <p>${escapeHtml(SIGNED_IN_NOTE)}</p>
          </div>
          <button type="button" data-sign-out="1" ${disabled}>Sair</button>
        </div>
      </div>
      ${helpHtml()}`;
  }

  function render() {
    if (!root) return;
    if (!auth.isConfigured()) {
      root.innerHTML = unavailableHtml();
      return;
    }
    const session = auth.getSession();
    root.innerHTML = session ? signedInHtml(session) : visitorHtml();
  }

  function validateLocal(email, password, kind) {
    if (!email || !password) return EMPTY_FIELDS;
    if (!looksLikeEmail(email)) return INVALID_EMAIL;
    if (kind === "sign-up" && password.length < MIN_PASSWORD) return WEAK_PASSWORD;
    return "";
  }

  async function submit(kind, email, password) {
    lastEmail = email;
    const local = validateLocal(email, password, kind);
    if (local) {
      message = local;
      render();
      return;
    }
    busy = true;
    message = "";
    render();
    const result = kind === "sign-up" ? await auth.signUp({ email, password }) : await auth.signIn({ email, password });
    busy = false;
    if (result.ok && result.session) {
      message = "";
      if (typeof showToast === "function") {
        showToast(kind === "sign-up" ? "Conta criada." : "Você entrou.");
      }
    } else if (result.ok && kind === "sign-up") {
      message = CREATED_WITHOUT_SESSION;
    } else if (result.ok) {
      message = GENERIC;
    } else {
      message = result.message;
    }
    render();
  }

  async function leave() {
    busy = true;
    message = "";
    render();
    const result = await auth.signOut();
    busy = false;
    message = result.ok ? "" : result.message;
    if (result.ok && typeof showToast === "function") showToast("Você saiu.");
    render();
  }

  if (root) {
    root.addEventListener("submit", (event) => {
      const form = event.target.closest("[data-account-form]");
      if (!form) return;
      event.preventDefault();
      const data = new FormData(form);
      const email = String(data.get("email") || "").trim();
      const password = String(data.get("password") || "");
      submit(form.dataset.accountForm, email, password);
    });
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-sign-out]");
      if (!button) return;
      event.preventDefault();
      leave();
    });
  }

  auth.subscribe(() => {
    render();
  });

  return { render };
}

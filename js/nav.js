const COLLAPSED_KEY = "easy-chess-nav-collapsed";
const THEME_KEY = "easy-chess-theme";
const mobile = window.matchMedia("(max-width: 900px)");

export function createNav() {
  const root = document.documentElement;
  const collapseBtn = document.getElementById("nav-collapse");
  const links = document.querySelectorAll("#nav [data-nav]");
  const title = document.getElementById("topbar-title");
  const userName = document.getElementById("nav-user-name");
  const avatar = document.getElementById("nav-avatar");
  const count = document.getElementById("nav-games-count");
  const themeBtn = document.getElementById("nav-theme");

  function paintCollapseBtn() {
    const collapsed = root.classList.contains("nav-collapsed");
    const label = mobile.matches ? "Fechar menu" : collapsed ? "Expandir menu (Ctrl+B)" : "Recolher menu (Ctrl+B)";
    collapseBtn.title = label;
    collapseBtn.setAttribute("aria-label", label);
  }

  function setCollapsed(on) {
    root.classList.toggle("nav-collapsed", on);
    localStorage.setItem(COLLAPSED_KEY, on ? "1" : "0");
    paintCollapseBtn();
  }

  function setDrawer(open) {
    document.body.classList.toggle("nav-open", open);
  }

  collapseBtn.addEventListener("click", () => {
    if (mobile.matches) setDrawer(false);
    else setCollapsed(!root.classList.contains("nav-collapsed"));
  });
  document.getElementById("nav-open").addEventListener("click", () => setDrawer(true));
  document.getElementById("nav-scrim").addEventListener("click", () => setDrawer(false));
  mobile.addEventListener("change", () => {
    setDrawer(false);
    paintCollapseBtn();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
      e.preventDefault();
      if (mobile.matches) setDrawer(!document.body.classList.contains("nav-open"));
      else setCollapsed(!root.classList.contains("nav-collapsed"));
    }
  });
  paintCollapseBtn();

  function paintThemeBtn() {
    const dark = root.dataset.theme === "dark";
    const label = dark ? "Tema claro" : "Tema escuro";
    themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
    themeBtn.title = label;
    themeBtn.setAttribute("aria-label", label);
    const text = themeBtn.querySelector(".nav-text");
    if (text) text.textContent = label;
  }

  function setTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    root.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignora cota cheia */ }
    paintThemeBtn();
  }

  themeBtn.addEventListener("click", () => {
    setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  });
  paintThemeBtn();

  function setActive(page, label) {
    links.forEach((a) => {
      const on = a.dataset.nav === page;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    title.textContent = label;
    setDrawer(false);
  }

  function setUser(name) {
    userName.textContent = name || "Defina seu nick";
    avatar.textContent = name ? name[0].toUpperCase() : "?";
  }

  function setCount(n) {
    count.textContent = n ? String(n) : "";
  }

  return { setActive, setUser, setCount };
}

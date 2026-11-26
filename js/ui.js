export function createFeedback(els) {
  function showToast(msg, isError) {
    els.toast.textContent = msg;
    els.toast.classList.toggle("error", !!isError);
    els.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.remove("show"), isError ? 4500 : 2600);
  }

  function showBanner(msg) {
    els.banner.textContent = msg;
    els.banner.classList.add("show");
  }

  return { showToast, showBanner };
}

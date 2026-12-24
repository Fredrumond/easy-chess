export function createFeedback(els) {
  let locked = false;

  function showToast(msg, isError) {
    els.toast.textContent = msg;
    els.toast.classList.toggle("error", !!isError);
    els.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.remove("show"), isError ? 4500 : 2600);
  }

  function showBanner(msg, fatal) {
    if (locked) return;
    if (fatal) locked = true;
    els.banner.textContent = msg;
    els.banner.classList.add("show");
  }

  function setBanner(html) {
    if (locked) return;
    if (!html) {
      els.banner.classList.remove("show");
      els.banner.textContent = "";
      return;
    }
    els.banner.innerHTML = html;
    els.banner.classList.add("show");
  }

  return { showToast, showBanner, setBanner };
}

export function uid() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch (_) {}
  return String(Date.now()) + Math.random().toString(16).slice(2);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatDate(pgnDate) {
  if (!pgnDate || pgnDate === "????.??.??") return "—";
  const parts = pgnDate.split(".");
  if (parts.length === 3) return `${Number(parts[2])}/${Number(parts[1])}/${parts[0]}`;
  return pgnDate.replace(/\./g, "/");
}

export function readFileAsText(file) {
  if (file.text) return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Falha ao ler arquivo"));
    reader.readAsText(file);
  });
}

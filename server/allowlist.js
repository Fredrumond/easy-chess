const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAllowedUserIds(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => UUID_RE.test(item))
    .map((item) => item.toLowerCase());
}

export function isAllowedUserId(userId, allowedIds) {
  const id = String(userId || "").trim().toLowerCase();
  if (!id || !UUID_RE.test(id)) return false;
  const list = Array.isArray(allowedIds) ? allowedIds : parseAllowedUserIds(allowedIds);
  return list.includes(id);
}

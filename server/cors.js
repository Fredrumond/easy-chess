const DEFAULT_ORIGINS = ["http://localhost:8765"];

export function parseOrigins(value) {
  const listed = String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const origins = listed.length ? listed : DEFAULT_ORIGINS.slice();
  if (!origins.includes("http://localhost:8765")) origins.push("http://localhost:8765");
  return origins;
}

export function corsHeaders(origin, allowed) {
  const headers = { Vary: "Origin" };
  const requestOrigin = String(origin || "").trim();
  const list = Array.isArray(allowed) ? allowed : parseOrigins(allowed);
  if (requestOrigin && list.includes(requestOrigin)) {
    headers["Access-Control-Allow-Origin"] = requestOrigin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

export function isOriginAllowed(origin, allowed) {
  const requestOrigin = String(origin || "").trim();
  if (!requestOrigin) return false;
  const list = Array.isArray(allowed) ? allowed : parseOrigins(allowed);
  return list.includes(requestOrigin);
}

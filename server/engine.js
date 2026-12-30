export const ENGINE_DEPTH = 14;
export const ENGINE_MIN_DEPTH = ENGINE_DEPTH - 1;

export function engineRow(engine, ply) {
  if (!engine || typeof engine !== "object" || Array.isArray(engine)) return null;
  const row = engine[ply] ?? engine[String(ply)];
  return row && typeof row === "object" ? row : null;
}

export function rowReady(row, ply) {
  if (!row || (Number(row.depth) || 0) < ENGINE_MIN_DEPTH) return false;
  if (ply === 0) return true;
  return Boolean(row.klass);
}

export function isEngineComplete(engine, plyCount) {
  const total = Number(plyCount);
  if (!Number.isInteger(total) || total < 1) return false;
  for (let ply = 0; ply < total; ply += 1) {
    if (!rowReady(engineRow(engine, ply), ply)) return false;
  }
  return true;
}

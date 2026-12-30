import { escapeHtml } from "./util.js?v=20261128";
import { parseHeaders, playedAtFromParts, momentEnd } from "./pgn.js?v=20261219";
import { gamesGateHtml } from "./account-session.js?v=20261230f";

export function createStatsPage(deps) {
  const { getGames, getGamesViewState, getMyName, myColor, outcomeForMe, onRetryGames } = deps;
  let statsOpen = false;
let statsSpeed = null;
let statsColor = "all";
let statsOpeningSort = "games";
const statsOpeningOpen = new Set();
const headerCache = new Map();
const SPEED_ORDER = ["rapid", "blitz", "bullet", "daily", "other"];
const SPEED_LABEL = {
  rapid: "Rápida",
  blitz: "Blitz",
  bullet: "Bullet",
  daily: "Diária",
  other: "Outras",
};

function gameHeaders(game) {
  if (!game) return {};
  if (headerCache.has(game.id)) return headerCache.get(game.id);
  const headers = parseHeaders(game.pgn || "");
  headerCache.set(game.id, headers);
  return headers;
}

function parseElo(value) {
  const n = Number(String(value || "").trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function timeClassOf(game) {
  const tc = String(game.timeControl || gameHeaders(game).TimeControl || "").trim();
  if (!tc || tc === "-" || tc === "?") return "other";
  if (tc.includes("/")) return "daily";
  const match = /^(\d+)\s*(?:\+\s*(\d+))?$/.exec(tc);
  if (!match) return "other";
  const estimated = Number(match[1]) + 40 * Number(match[2] || 0);
  if (estimated < 180) return "bullet";
  if (estimated < 600) return "blitz";
  return "rapid";
}

function gameMoment(game) {
  const headers = gameHeaders(game);
  const t = playedAtFromParts(
    game.date || headers.Date || "",
    game.endTime || momentEnd(headers)
  );
  if (t == null) {
    const imported = Date.parse(game.importedAt || "");
    return { t: Number.isFinite(imported) ? imported : 0, dated: false };
  }
  return { t, dated: true };
}

function ratingPair(game) {
  const headers = gameHeaders(game);
  const white = parseElo(game.whiteElo || headers.WhiteElo);
  const black = parseElo(game.blackElo || headers.BlackElo);
  const color = myColor(game);
  if (color === "white") return { me: white, opp: black };
  if (color === "black") return { me: black, opp: white };
  return { me: null, opp: null };
}

function formatStatsDate(ts) {
  const date = new Date(ts);
  const months = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  return `${date.getUTCDate()} de ${months[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

function niceScale(minE, maxE) {
  const span = Math.max(maxE - minE, 40);
  const lo = minE - span * 0.2;
  const hi = maxE + span * 0.22;
  const steps = [25, 50, 100, 200, 250, 500, 1000];
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    step = candidate;
    if ((hi - lo) / candidate <= 5) break;
  }
  const niceLo = Math.floor(lo / step) * step;
  const niceHi = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let value = niceLo; value <= niceHi + step * 0.01; value += step) ticks.push(value);
  return { min: niceLo, max: Math.max(niceHi, niceLo + step), ticks };
}

function speedIcon(speed) {
  if (speed === "blitz" || speed === "bullet") {
    return `<svg class="stats-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-14h-7l0-6z" fill="currentColor"/></svg>`;
  }
  if (speed === "daily") {
    return `<svg class="stats-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 3.5v4M16 3.5v4M4 10h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  return `<svg class="stats-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7.25" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9.2V13l2.4 1.6M9.2 3.6h5.6M12 3.6V5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}

function recordIcon(kind) {
  if (kind === "games") {
    return `<svg class="stats-ico sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  }
  if (kind === "win") {
    return `<svg class="stats-ico sm win" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v10M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (kind === "draw") {
    return `<svg class="stats-ico sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 10h10M7 14h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  return `<svg class="stats-ico sm loss" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}

function pctText(part, total) {
  if (!total) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

function ptCount(n, singular, plural) {
  return `${n} ${n === 1 ? singular : plural}`;
}

const OPENING_WINDOW = 80;

function recentFinishedGames(gameList, limit) {
  return gameList
    .map((game, index) => ({ game, index, moment: gameMoment(game) }))
    .filter(({ game }) => ["win", "loss", "draw"].includes(outcomeForMe(game).kind))
    .sort((a, b) => b.moment.t - a.moment.t || b.index - a.index)
    .slice(0, limit)
    .map((item) => item.game);
}

function localDayKey(ts) {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function pgnDayKey(game) {
  const headers = gameHeaders(game);
  const match = /^(\d{4})\.(\d{2})\.(\d{2})/.exec(game.date || headers.Date || "");
  if (!match || match[1] === "????") return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function formatDayKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  const months = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  return `${day} de ${months[month - 1]} de ${year}`;
}

function openingFamilyName(name) {
  const raw = String(name || "").trim();
  if (!raw) return "Não identificada";
  const cut = raw.split(":")[0].trim();
  return cut || raw;
}

function openingScoreValue(wins, draws, losses) {
  const played = wins + draws + losses;
  if (!played) return 0;
  return (wins + draws * 0.5) / played;
}

function formatEcoSet(ecos) {
  const list = [...ecos].filter(Boolean).sort();
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  return `${list[0]}–${list[list.length - 1]}`;
}

function variationLabel(name, family) {
  if (!name || name === "Não identificada") return name;
  if (name === family) return "Linha principal";
  const prefix = `${family}:`;
  if (name.startsWith(prefix)) {
    const rest = name.slice(prefix.length).trim();
    return rest || "Linha principal";
  }
  return name;
}

function sortOpeningRows(rows) {
  rows.sort((a, b) => {
    if (statsOpeningSort === "best") return b.score - a.score || b.played - a.played;
    if (statsOpeningSort === "worst") return a.score - b.score || b.played - a.played;
    return b.played - a.played || b.score - a.score;
  });
  return rows;
}

function collectOpeningStats(gameList) {
  const families = new Map();
  for (const game of gameList) {
    const kind = outcomeForMe(game).kind;
    if (!["win", "loss", "draw"].includes(kind)) continue;
    const family = openingFamilyName(game.opening);
    const variation = String(game.opening || "").trim() || "Não identificada";
    if (!families.has(family)) {
      families.set(family, {
        family,
        wins: 0,
        draws: 0,
        losses: 0,
        ecos: new Set(),
        variations: new Map(),
      });
    }
    const row = families.get(family);
    if (kind === "win") row.wins += 1;
    else if (kind === "draw") row.draws += 1;
    else row.losses += 1;
    if (game.eco) row.ecos.add(game.eco);
    if (!row.variations.has(variation)) {
      row.variations.set(variation, {
        name: variation,
        eco: game.eco || "",
        wins: 0,
        draws: 0,
        losses: 0,
      });
    }
    const item = row.variations.get(variation);
    if (kind === "win") item.wins += 1;
    else if (kind === "draw") item.draws += 1;
    else item.losses += 1;
    if (game.eco) item.eco = game.eco;
  }
  return sortOpeningRows(
    [...families.values()].map((row) => {
      const played = row.wins + row.draws + row.losses;
      const variations = sortOpeningRows(
        [...row.variations.values()].map((item) => {
          const itemPlayed = item.wins + item.draws + item.losses;
          return {
            ...item,
            played: itemPlayed,
            score: openingScoreValue(item.wins, item.draws, item.losses),
          };
        })
      );
      return {
        family: row.family,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        played,
        score: openingScoreValue(row.wins, row.draws, row.losses),
        eco: formatEcoSet(row.ecos),
        variations: variations.length > 1 ? variations : [],
      };
    })
  );
}

function statsOpBar(wins, draws, losses) {
  const played = wins + draws + losses;
  if (!played) return `<div class="stats-op-bar empty"></div>`;
  const parts = [
    ["w", wins],
    ["d", draws],
    ["l", losses],
  ]
    .filter(([, count]) => count > 0)
    .map(
      ([cls, count]) =>
        `<span class="${cls}" style="width:${((count / played) * 100).toFixed(2)}%"></span>`
    )
    .join("");
  return `<div class="stats-op-bar" title="${wins} vitórias · ${draws} empates · ${losses} derrotas">${parts}</div>`;
}

function statsOpScoreClass(score, played) {
  if (played < 2) return "mid";
  if (score >= 0.55) return "good";
  if (score <= 0.45) return "bad";
  return "mid";
}

function renderOpeningRow(row, expanded, color) {
  const canToggle = row.variations.length > 1;
  const score = `${(row.score * 100).toFixed(1)}%`;
  const gamesLabel = row.played === 1 ? "1 partida" : `${row.played} partidas`;
  const eco = row.eco ? `<span class="eco">${escapeHtml(row.eco)}</span>` : "";
  const chev = canToggle
    ? `<span class="stats-op-chev${expanded ? " open" : ""}" aria-hidden="true"></span>`
    : `<span class="stats-op-chev spacer"></span>`;
  const tag = canToggle ? "button" : "div";
  const extra = canToggle
    ? `type="button" data-opening-color="${color}" data-opening-toggle="${escapeHtml(row.family)}" aria-expanded="${expanded ? "true" : "false"}"`
    : "";
  let html = `<${tag} class="stats-op-row${canToggle ? " tog" : ""}" ${extra}>
      ${chev}
      <div class="stats-op-main">
        <div class="stats-op-head">
          <strong>${escapeHtml(row.family)}</strong>
          <span class="meta">${eco}${eco ? " · " : ""}${gamesLabel}</span>
        </div>
        <div class="stats-op-metrics">
          ${statsOpBar(row.wins, row.draws, row.losses)}
          <span class="stats-op-score ${statsOpScoreClass(row.score, row.played)}">${score}</span>
        </div>
      </div>
    </${tag}>`;
  if (canToggle && expanded) {
    html += `<div class="stats-op-vars">${row.variations
      .map((item) => {
        const label = variationLabel(item.name, row.family);
        const itemScore = `${(item.score * 100).toFixed(1)}%`;
        const itemGames = item.played === 1 ? "1 partida" : `${item.played} partidas`;
        const itemEco = item.eco ? `<span class="eco">${escapeHtml(item.eco)}</span>` : "";
        return `<div class="stats-op-row var">
            <span class="stats-op-chev spacer"></span>
            <div class="stats-op-main">
              <div class="stats-op-head">
                <strong>${escapeHtml(label)}</strong>
                <span class="meta">${itemEco}${itemEco ? " · " : ""}${itemGames}</span>
              </div>
              <div class="stats-op-metrics">
                ${statsOpBar(item.wins, item.draws, item.losses)}
                <span class="stats-op-score ${statsOpScoreClass(item.score, item.played)}">${itemScore}</span>
              </div>
            </div>
          </div>`;
      })
      .join("")}</div>`;
  }
  return html;
}

function renderOpeningColumn(title, gameList, color) {
  const rows = collectOpeningStats(gameList);
  const countLabel = ptCount(gameList.length, "partida", "partidas");
  if (!rows.length) {
    return `<div class="stats-op-col">
      <h3>${title} <span>0</span></h3>
      <p class="stats-none">Nenhuma partida neste recorte.</p>
    </div>`;
  }
  return `<div class="stats-op-col">
    <h3>${title} <span>${countLabel}</span></h3>
    <div class="stats-op-list">
      ${rows
        .map((row) => renderOpeningRow(row, statsOpeningOpen.has(`${color}:${row.family}`), color))
        .join("")}
    </div>
  </div>`;
}

function renderOpeningsBlock(gameList) {
  const finished = gameList.filter((game) => ["win", "loss", "draw"].includes(outcomeForMe(game).kind));
  const windowGames = recentFinishedGames(gameList, OPENING_WINDOW);
  const sortBtn = (key, label) =>
    `<button type="button" data-opening-sort="${key}" class="${statsOpeningSort === key ? "on" : ""}">${label}</button>`;
  const windowLabel =
    finished.length > windowGames.length
      ? `Últimas ${windowGames.length} de ${finished.length}`
      : ptCount(windowGames.length, "partida deste ritmo", "partidas deste ritmo");
  if (!windowGames.length) {
    return `<section class="stats-openings">
      <div class="stats-op-title">
        <h2>Abertura × resultado</h2>
      </div>
      <p class="stats-none">Nenhuma partida com resultado neste ritmo.</p>
    </section>`;
  }
  const white = windowGames.filter((game) => myColor(game) === "white");
  const black = windowGames.filter((game) => myColor(game) === "black");
  return `<section class="stats-openings">
    <div class="stats-op-title">
      <h2>Abertura × resultado <span>${windowLabel}</span></h2>
      <div class="stats-op-tools">
        <div class="stats-op-legend" aria-hidden="true">
          <span><i class="w"></i>V</span>
          <span><i class="d"></i>E</span>
          <span><i class="l"></i>D</span>
        </div>
        <div class="stats-op-sort">
          ${sortBtn("games", "Mais jogadas")}
          ${sortBtn("best", "Melhor")}
          ${sortBtn("worst", "Pior")}
        </div>
      </div>
    </div>
    <div class="stats-op-cols">
      ${renderOpeningColumn("Brancas", white, "white")}
      ${renderOpeningColumn("Pretas", black, "black")}
    </div>
  </section>`;
}

function sessionResultText(row) {
  const parts = [
    ptCount(row.played, "partida", "partidas"),
    ptCount(row.wins, "vitória", "vitórias"),
  ];
  if (row.draws) parts.push(ptCount(row.draws, "empate", "empates"));
  if (row.losses) parts.push(ptCount(row.losses, "derrota", "derrotas"));
  return parts.join(" · ");
}

function renderSessionGroup(title, gameList) {
  const rows = collectOpeningStats(gameList).sort(
    (a, b) => b.played - a.played || b.losses - a.losses || a.family.localeCompare(b.family)
  );
  if (!rows.length) return "";
  const items = rows
    .map((row) => {
      const warn = row.played >= 2 && row.losses > row.wins;
      return `<li class="stats-session-item${warn ? " warn" : ""}">
        <span class="name">${escapeHtml(row.family)}${warn ? "<em>repetindo e perdendo</em>" : ""}</span>
        <span class="meta">${sessionResultText(row)}</span>
      </li>`;
    })
    .join("");
  return `<div class="stats-session-group">
    <h4>${title}</h4>
    <ul class="stats-session-list">${items}</ul>
  </div>`;
}

function renderSessionBlock(gameList) {
  const dated = [];
  for (const game of gameList) {
    const key = pgnDayKey(game);
    if (!key) continue;
    if (!["win", "loss", "draw"].includes(outcomeForMe(game).kind)) continue;
    dated.push({ game, key, t: gameMoment(game).t });
  }
  if (!dated.length) {
    return `<section class="stats-session">
      <h3>Sessão</h3>
      <p class="stats-none">Nenhuma partida com data neste ritmo.</p>
    </section>`;
  }
  const todayKey = localDayKey(Date.now());
  const byDay = new Map();
  for (const item of dated) {
    if (!byDay.has(item.key)) byDay.set(item.key, []);
    byDay.get(item.key).push(item);
  }
  const latestKey = [...byDay.keys()].sort().pop();
  const isToday = byDay.has(todayKey);
  const key = isToday ? todayKey : latestKey;
  const dayGames = byDay.get(key).map((item) => item.game);
  const title = isToday ? "Sessão de hoje" : `Sessão de ${formatDayKey(key)}`;
  const note = isToday ? "" : `<p class="stats-session-note">Dia mais recente com partidas neste ritmo.</p>`;
  const white = dayGames.filter((game) => myColor(game) === "white");
  const black = dayGames.filter((game) => myColor(game) === "black");
  return `<section class="stats-session">
    <h3>${title}</h3>
    ${note}
    ${renderSessionGroup("Brancas", white)}
    ${renderSessionGroup("Pretas", black)}
  </section>`;
}

function renderRatingChart(points) {
  const width = 920;
  const height = 300;
  const plot = { l: 8, r: 12, t: 16, b: 44 };
  const elos = points.map((point) => point.elo);
  const scale = niceScale(Math.min(...elos), Math.max(...elos));
  const innerW = width - plot.l - plot.r;
  const innerH = height - plot.t - plot.b;
  const yOf = (elo) => plot.t + (1 - (elo - scale.min) / (scale.max - scale.min || 1)) * innerH;

  if (points.length === 1) {
    const y = yOf(points[0].elo);
    points[0]._x = plot.l + innerW * 0.5;
    points[0]._y = y;
  } else {
    const start = points[0].t;
    const span = points[points.length - 1].t - start || 1;
    points.forEach((point) => {
      point._x = plot.l + ((point.t - start) / span) * innerW;
      point._y = yOf(point.elo);
    });
  }

  const lineCoords =
    points.length === 1
      ? [
          [points[0]._x - 28, points[0]._y],
          [points[0]._x + 28, points[0]._y],
        ]
      : points.map((point) => [point._x, point._y]);
  const line = lineCoords
    .map((coord, index) => `${index ? "L" : "M"}${coord[0].toFixed(1)},${coord[1].toFixed(1)}`)
    .join(" ");
  const baseY = (plot.t + innerH).toFixed(1);
  const area = `${line} L${lineCoords[lineCoords.length - 1][0].toFixed(1)},${baseY} L${lineCoords[0][0].toFixed(1)},${baseY} Z`;
  const grids = scale.ticks
    .map((tick) => {
      const y = yOf(tick);
      if (y < plot.t - 1 || y > plot.t + innerH + 1) return "";
      return `<line x1="0" y1="${y.toFixed(1)}" x2="${width}" y2="${y.toFixed(1)}" class="stats-grid"/><text x="10" y="${(y - 6).toFixed(1)}" class="stats-ylabel">${tick}</text>`;
    })
    .join("");

  let labels = "";
  if (points.length === 1) {
    const text = points[0].dated ? formatStatsDate(points[0].t) : "Sem data";
    labels = `<text x="${points[0]._x.toFixed(1)}" y="${height - 14}" text-anchor="middle" class="stats-xlabel">${escapeHtml(text)}</text>`;
  } else {
    const labelCount = Math.min(4, points.length);
    const used = new Set();
    for (let i = 0; i < labelCount; i++) {
      const index = Math.round((i * (points.length - 1)) / (labelCount - 1));
      if (used.has(index)) continue;
      used.add(index);
      const point = points[index];
      const anchor = index === 0 ? "start" : index === points.length - 1 ? "end" : "middle";
      const text = point.dated ? formatStatsDate(point.t) : `Partida ${index + 1}`;
      labels += `<text x="${point._x.toFixed(1)}" y="${height - 14}" text-anchor="${anchor}" class="stats-xlabel">${escapeHtml(text)}</text>`;
    }
  }

  return `
    <svg class="stats-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução do rating">
      <defs>
        <linearGradient id="stats-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="stats-area-stop" stop-color="var(--chart)" stop-opacity="0.45"/>
          <stop offset="72%" class="stats-area-stop" stop-color="var(--chart)" stop-opacity="0.08"/>
          <stop offset="100%" class="stats-area-stop" stop-color="var(--chart)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grids}
      ${points.length === 1 ? "" : `<path d="${area}" fill="url(#stats-area)"/><path class="stats-line" d="${line}"/>`}
      <line class="stats-guide" y1="${plot.t}" y2="${plot.t + innerH}" visibility="hidden"/>
      <circle class="stats-dot" r="5" visibility="hidden"/>
      ${
        points.length === 1
          ? `<circle class="stats-dot" cx="${points[0]._x.toFixed(1)}" cy="${points[0]._y.toFixed(1)}" r="5.5"/>`
          : ""
      }
      ${labels}
    </svg>`;
}

function bindStatsChart(root, points) {
  const svg = root.querySelector(".stats-svg");
  const tip = root.querySelector(".stats-tip");
  if (!svg || !tip || !points.length) return;
  const guide = svg.querySelector(".stats-guide");
  const dot = svg.querySelector(".stats-dot");
  const viewBox = svg.viewBox.baseVal;
  const move = (event) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((event.clientX - rect.left) / rect.width) * viewBox.width;
    let best = points[0];
    let bestDist = Infinity;
    for (const point of points) {
      const dist = Math.abs(point._x - x);
      if (dist < bestDist) {
        best = point;
        bestDist = dist;
      }
    }
    guide.setAttribute("x1", best._x);
    guide.setAttribute("x2", best._x);
    guide.setAttribute("visibility", "visible");
    dot.setAttribute("cx", best._x);
    dot.setAttribute("cy", best._y);
    dot.setAttribute("visibility", "visible");
    const when = best.dated ? formatStatsDate(best.t) : "Data indisponível";
    const opponent = best.opponent ? `vs ${best.opponent}` : "";
    const result = best.resultLabel && best.resultLabel !== "*" ? best.resultLabel : "";
    tip.innerHTML = `<b>${best.elo}</b><span>${escapeHtml(when)}</span><span class="muted">${escapeHtml(opponent)}${opponent && result ? " · " : ""}${escapeHtml(result)}</span>`;
    tip.hidden = false;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    let left = event.clientX + 14;
    let top = event.clientY - tipHeight - 12;
    if (left + tipWidth > window.innerWidth - 8) left = event.clientX - tipWidth - 14;
    if (top < 8) top = event.clientY + 16;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => {
    tip.hidden = true;
    guide.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerleave", hide);
}

function renderStats() {
  const root = document.getElementById("stats-root");
  if (!root) return;
  const status = typeof getGamesViewState === "function" ? getGamesViewState() : "ready";
  if (status !== "ready") {
    root.innerHTML = `<h1 class="page-title">Estatísticas</h1>${gamesGateHtml(status, escapeHtml)}`;
    return;
  }
  const mine = getGames().filter((game) => myColor(game));
  if (!mine.length) {
    const who = escapeHtml((getMyName() || "").trim() || "você");
    root.innerHTML = `
      <div class="stats-empty">
        <h2>Estatísticas</h2>
        <p>Nenhuma partida de <strong>${who}</strong> por aqui.</p>
        <p>Importe um PGN e confira se o campo <strong>Eu</strong> é o mesmo nome das partidas.</p>
      </div>`;
    return;
  }

  const grouped = new Map();
  mine.forEach((game) => {
    const speed = timeClassOf(game);
    if (!grouped.has(speed)) grouped.set(speed, []);
    grouped.get(speed).push(game);
  });
  const speeds = SPEED_ORDER.filter((speed) => grouped.has(speed));
  if (!speeds.includes(statsSpeed)) {
    statsSpeed = speeds
      .slice()
      .sort((a, b) => grouped.get(b).length - grouped.get(a).length)[0];
  }
  const pool = grouped.get(statsSpeed) || [];
  const points = pool
    .map((game, index) => {
      const pair = ratingPair(game);
      if (pair.me == null) return null;
      const moment = gameMoment(game);
      const outcome = outcomeForMe(game);
      const color = myColor(game);
      return {
        t: moment.t,
        dated: moment.dated,
        elo: pair.me,
        opponent: color === "white" ? game.black : game.white,
        resultLabel: outcome.label,
        index,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.t - b.t || a.index - b.index);
  points.forEach((point, index) => {
    point.t += index;
  });

  const current = points.length ? points[points.length - 1].elo : null;
  const peak = points.length ? Math.max(...points.map((point) => point.elo)) : null;
  const first = points.length ? points[0].elo : null;
  let deltaHtml = "";
  if (current != null && peak != null && current < peak) {
    deltaHtml = `<span class="stats-delta down" title="Abaixo do rating mais alto deste ritmo">↓ ${peak - current}</span>`;
  } else if (current != null && first != null && current > first) {
    deltaHtml = `<span class="stats-delta up" title="Ganho desde a primeira partida deste ritmo">↑ ${current - first}</span>`;
  } else if (current != null && points.length > 1) {
    deltaHtml = `<span class="stats-delta flat">0</span>`;
  }

  const oppValues = pool.map((game) => ratingPair(game).opp).filter((value) => value != null);
  const oppAvg = oppValues.length
    ? Math.round(oppValues.reduce((sum, value) => sum + value, 0) / oppValues.length)
    : null;
  const finished = pool.filter((game) => ["win", "loss", "draw"].includes(outcomeForMe(game).kind));
  const score = finished.reduce((sum, game) => {
    const kind = outcomeForMe(game).kind;
    return sum + (kind === "win" ? 1 : kind === "draw" ? 0.5 : 0);
  }, 0);
  const scorePct = finished.length ? `${((score / finished.length) * 100).toFixed(1)}%` : "—";

  const colorPool = statsColor === "all" ? pool : pool.filter((game) => myColor(game) === statsColor);
  const wins = colorPool.filter((game) => outcomeForMe(game).kind === "win").length;
  const draws = colorPool.filter((game) => outcomeForMe(game).kind === "draw").length;
  const losses = colorPool.filter((game) => outcomeForMe(game).kind === "loss").length;
  const played = wins + draws + losses;
  const speedButtons = speeds
    .map((speed) => {
      const count = grouped.get(speed).length;
      const label = count === 1 ? "1 partida" : `${count} partidas`;
      return `<button type="button" class="${speed === statsSpeed ? "on" : ""}" data-speed="${speed}" title="${label}">${speed === statsSpeed ? speedIcon(speed) : ""}${SPEED_LABEL[speed]}</button>`;
    })
    .join("");
  const chartHtml = points.length
    ? renderRatingChart(points)
    : `<p class="stats-chart-empty">Esses PGNs não trazem rating. O gráfico usa as tags WhiteElo e BlackElo.</p>`;
  const recordHtml = played
    ? `<div class="stats-record">
        <div>
          <div class="lbl">${recordIcon("games")} Partidas</div>
          <div class="num">${played}</div>
        </div>
        <div>
          <div class="lbl">${recordIcon("win")} Vitórias <span class="pct">${pctText(wins, played)}</span></div>
          <div class="num">${wins}</div>
        </div>
        <div>
          <div class="lbl">${recordIcon("draw")} Empates <span class="pct">${pctText(draws, played)}</span></div>
          <div class="num">${draws}</div>
        </div>
        <div>
          <div class="lbl">${recordIcon("loss")} Derrotas <span class="pct">${pctText(losses, played)}</span></div>
          <div class="num">${losses}</div>
        </div>
      </div>`
    : `<p class="stats-none">${
        statsColor === "white"
          ? "Nenhuma partida de brancas neste ritmo."
          : statsColor === "black"
            ? "Nenhuma partida de pretas neste ritmo."
            : "Nenhuma partida com resultado neste ritmo."
      }</p>`;

  root.innerHTML = `
    <div class="stats-top">
      <div class="stats-speed">${speedButtons}</div>
      <div class="stats-now-wrap">
        <span class="stats-now">${current == null ? "—" : current}</span>
        ${deltaHtml}
      </div>
    </div>
    <div class="stats-chart">${chartHtml}</div>
    <div class="stats-tip" hidden></div>
    <div class="stats-highlights">
      <div>
        <span>Rating mais alto</span>
        <strong>${peak == null ? "—" : peak}</strong>
      </div>
      <div title="Média do rating dos adversários neste ritmo">
        <span>Oponente médio</span>
        <strong>${oppAvg == null ? "—" : oppAvg}</strong>
      </div>
      <div title="Vitória vale 1 ponto e empate vale meio ponto">
        <span>Aproveitamento</span>
        <strong>${scorePct}</strong>
      </div>
    </div>
    <div class="stats-tabs" role="tablist">
      <button type="button" data-stats-color="all" class="${statsColor === "all" ? "on" : ""}" role="tab">Todas as partidas</button>
      <button type="button" data-stats-color="white" class="${statsColor === "white" ? "on" : ""}" role="tab">Brancas</button>
      <button type="button" data-stats-color="black" class="${statsColor === "black" ? "on" : ""}" role="tab">Pretas</button>
    </div>
    ${recordHtml}
    ${renderOpeningsBlock(pool)}
    ${renderSessionBlock(pool)}`;
  bindStatsChart(root, points);
}

  function setOpen(next) {
    statsOpen = !!next;
    if (statsOpen) renderStats();
  }

document.getElementById("stats-page").addEventListener("click", (event) => {
  const retry = event.target.closest("[data-retry-games]");
  if (retry) {
    event.preventDefault();
    if (typeof onRetryGames === "function") onRetryGames();
    return;
  }
  const speedBtn = event.target.closest("[data-speed]");
  if (speedBtn) {
    statsSpeed = speedBtn.dataset.speed;
    renderStats();
    return;
  }
  const colorBtn = event.target.closest("[data-stats-color]");
  if (colorBtn) {
    statsColor = colorBtn.dataset.statsColor;
    renderStats();
    return;
  }
  const sortBtn = event.target.closest("[data-opening-sort]");
  if (sortBtn) {
    statsOpeningSort = sortBtn.dataset.openingSort;
    renderStats();
    return;
  }
  const toggleBtn = event.target.closest("[data-opening-toggle]");
  if (!toggleBtn) return;
  const family = `${toggleBtn.dataset.openingColor}:${toggleBtn.dataset.openingToggle}`;
  if (statsOpeningOpen.has(family)) statsOpeningOpen.delete(family);
  else statsOpeningOpen.add(family);
  renderStats();
});

  return {
    isOpen: () => statsOpen,
    setOpen,
    render: renderStats,
  };
}

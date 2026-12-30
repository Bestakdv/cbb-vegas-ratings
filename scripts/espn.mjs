import { setTimeout as delay } from 'node:timers/promises';

const BASE_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};
const CONCURRENCY = 12;
export const SEASON_START = '2026-10-30';
const CONFERENCES = {
  1: 'AmEast', 2: 'ACC', 3: 'A-10', 4: 'Big East', 5: 'Big Sky', 6: 'Big South',
  7: 'Big Ten', 8: 'Big 12', 9: 'Big West', 10: 'CAA', 11: 'CUSA', 12: 'Ivy',
  13: 'MAAC', 14: 'MAC', 16: 'MEAC', 18: 'MVC', 19: 'NEC', 20: 'OVC',
  21: 'Pac-12', 22: 'Patriot', 23: 'SEC', 24: 'SoCon', 25: 'Southland', 26: 'SWAC',
  27: 'Sun Belt', 29: 'WCC', 30: 'WAC', 44: 'MWC', 45: 'Horizon', 46: 'ASUN',
  49: 'Summit', 62: 'American',
};

export function easternDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(now);
}

// Advance by calendar days so the fall clock change cannot affect recency weights.
function seasonDates(through) {
  const dates = [];
  const end = new Date(through);
  for (const date = new Date(SEASON_START); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

async function getJSON(path) {
  const url = BASE_URL + path;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt > 0) throw new Error(`${url}: ${error.message}`, { cause: error });
      await delay(1500);
    }
  }
}

async function mapConcurrent(items, processItem) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await processItem(items[index]);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

function parseGame(event, teams, date, day) {
  const competition = event.competitions[0];
  const home = competition.competitors.find(team => team.homeAway === 'home');
  const away = competition.competitors.find(team => team.homeAway === 'away');
  for (const { team } of [home, away]) {
    teams[team.id] = {
      name: (team.shortDisplayName || team.displayName).replace(/\|/g, ' '),
      abbr: team.abbreviation,
      conf: CONFERENCES[team.conferenceId] ?? null,
    };
  }
  return {
    id: event.id, date, day,
    home: home.team.id, away: away.team.id,
    neutral: Boolean(competition.neutralSite),
    status: event.status.type.name,
    final: event.status.type.name === 'STATUS_FINAL',
    margin: Number(home.score) - Number(away.score),
  };
}

function validNumber(value) {
  return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
    && Number.isFinite(Number(value));
}

function parseLine(value) {
  if (value === 'PK') return 0;
  return validNumber(value) ? Number(value) : null;
}

function applySummary(game, summary) {
  if (summary.header?.competitions?.[0]?.neutralSite) game.neutral = true;
  const odds = summary.pickcenter?.[0];
  game.provider = typeof odds?.provider?.name === 'string' ? odds.provider.name.trim() : '';
  const spread = odds?.pointSpread?.home;
  const total = odds?.total?.over;
  game.openSpread = parseLine(spread?.open?.line);
  game.latestSpread = parseLine(spread?.close?.line);
  game.openTotal = parseLine(String(total?.open?.line ?? '').replace(/^o/i, ''));
  game.latestTotal = parseLine(String(total?.close?.line ?? '').replace(/^o/i, ''));
  if (validNumber(odds?.spread) && validNumber(odds?.overUnder)) {
    game.spread = Number(odds.spread);
    game.total = Number(odds.overUnder);
  }
}

export function lineHistory({ games, teams, collectedAt }, previous = []) {
  const records = new Map(previous.map(row => [row.id, row]));
  for (const game of games) {
    const saved = records.get(game.id);
    // A later request can fail or lose odds. Keep complete finals and their original timestamps.
    if (saved?.spread_change != null && saved.total_change != null && saved.provider) continue;
    const { latestSpread, latestTotal } = game;
    const missing = latestSpread == null && latestTotal == null
      && game.openSpread == null && game.openTotal == null;
    if (missing && saved?.status === game.status) continue;
    const provider = (missing ? saved?.provider : game.provider) || null;
    const sameBook = (missing || (provider && provider === saved?.provider)) ? saved : null;
    const openSpread = game.openSpread ?? sameBook?.open_spread ?? null;
    const openTotal = game.openTotal ?? sameBook?.open_total ?? null;
    // ESPN calls the latest quote "close" even before tipoff.
    const closeSpread = game.final ? latestSpread ?? sameBook?.close_spread ?? null : null;
    const closeTotal = game.final ? latestTotal ?? sameBook?.close_total ?? null : null;
    const row = {
      id: game.id, date: game.date, status: game.status, neutral: game.neutral,
      home_id: game.home, home: teams[game.home].name,
      away_id: game.away, away: teams[game.away].name,
      provider, collected_at: collectedAt,
      open_spread: openSpread, close_spread: closeSpread,
      spread_change: openSpread != null && closeSpread != null ? closeSpread - openSpread : null,
      open_total: openTotal, close_total: closeTotal,
      total_change: openTotal != null && closeTotal != null ? closeTotal - openTotal : null,
      current_spread: game.final ? null : latestSpread ?? null,
      current_total: game.final ? null : latestTotal ?? null,
    };
    records.set(game.id, row);
  }
  return [...records.values()].sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
}

export async function fetchSeason(through, request = getJSON, log = console.error) {
  const dates = seasonDates(through);
  log(`scoreboards: ${dates.length} dates through ${through}`);
  const boards = await mapConcurrent(dates, date =>
    request(`scoreboard?dates=${date.replaceAll('-', '')}&groups=50&limit=500`)
  );
  const teams = Object.create(null);
  const games = boards.flatMap((board, day) =>
    (board.events ?? []).map(event => parseGame(event, teams, dates[day], day))
  );

  log(`summaries: ${games.length} games`);
  let completed = 0;
  let failed = 0;
  await mapConcurrent(games, async game => {
    try {
      applySummary(game, await request(`summary?event=${game.id}`));
    } catch (error) {
      if (++failed <= 5) log(`  failed: ${error.message}`);
    }
    if (++completed % 250 === 0) log(`  ${completed}/${games.length}`);
  });
  log(`summaries done: ${games.length - failed} ok, ${failed} failed`);
  if (failed > 0.1 * games.length) throw new Error(`Refusing to fit: ${failed} failed summaries`);
  const collectedAt = new Date().toISOString();
  const providers = new Map();
  for (const game of games) {
    if (game.spread == null) continue;
    const name = game.provider || 'Unspecified';
    providers.set(name, (providers.get(name) ?? 0) + 1);
  }
  return { teams, games, through, collectedAt, providers: Object.fromEntries(providers) };
}

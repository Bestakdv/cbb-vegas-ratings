import assert from 'node:assert/strict';
import test from 'node:test';
import { easternDate, fetchSeason, lineHistory } from '../scripts/espn.mjs';
import { fitRatings } from '../scripts/model.mjs';
import { formatOutputs } from '../scripts/ratings.mjs';

const through = '2026-11-01';
const quiet = () => {};

test('line history waits for finals, keeps zeroes and preserves completed games', async () => {
  const odds = {
    provider: { name: ' Book A ' },
    pointSpread: { home: { open: { line: 'PK' }, close: { line: '+2.5' } } },
    total: { over: { open: { line: 'o150' }, close: { line: 'o148.5' } } },
  };
  const load = (status, entry) => fetchSeason('2026-10-30', async path =>
    path.startsWith('scoreboard') ? { events: [event('1', 1, 2, 0, 0, status)] }
      : { pickcenter: [entry] }, quiet);
  const pending = lineHistory(await load('STATUS_SCHEDULED', odds));
  assert.equal(pending[0].provider, 'Book A');
  assert.equal(pending[0].open_spread, 0);
  assert.equal(pending[0].current_spread, 2.5);
  assert.equal(pending[0].close_spread, null);
  assert.equal(pending[0].total_change, null);
  const final = lineHistory(await load('STATUS_FINAL', odds), pending);
  assert.equal(final.length, 1);
  assert.equal(final[0].spread_change, 2.5);
  assert.equal(final[0].total_change, -1.5);
  assert.equal(final[0].current_total, null);
  const missing = await load('STATUS_FINAL', {});
  assert.deepEqual(lineHistory(missing, final), final);
  assert.equal(lineHistory(missing, pending)[0].close_total, null);
  assert.equal(lineHistory(missing)[0].open_total, null);
  const partial = { provider: { name: 'Book B' }, pointSpread: { home: { close: { line: '-3' } } } };
  assert.equal(lineHistory(await load('STATUS_FINAL', partial), pending)[0].spread_change, null);
});

function competitor(id, homeAway, score) {
  const conferenceId = { 1: 2, 2: 2, 3: 3, 4: 99 }[id];
  return {
    homeAway, score: String(score),
    team: { id: String(id), shortDisplayName: `Team ${id}`, abbreviation: `T${id}`, conferenceId },
  };
}

function event(id, home, away, homeScore, awayScore, status = 'STATUS_FINAL') {
  const competitors = [competitor(home, 'home', homeScore), competitor(away, 'away', awayScore)];
  return { id, competitions: [{ competitors }], status: { type: { name: status } } };
}

function summary(spread, overUnder, neutralSite = false) {
  return { pickcenter: [{ spread, overUnder }], header: { competitions: [{ neutralSite }] } };
}

test('a mixed schedule reproduces all three original raw files byte for byte', async () => {
  const boards = {
    20261030: [event(0, 1, 2, 80, 72), event(1, 3, 4, 72, 62)],
    20261031: [event(2, 2, 3, 88, 73), event(3, 1, 3, 57, 74)],
    20261101: [event(4, 3, 1, 0, 0, 'STATUS_SCHEDULED'), event(5, 2, 1, 78, 73)],
  };
  const summaries = [
    summary(-5, 145), summary(3, 139), summary(-2, 140, true),
    {}, summary(-6, 150), summary(0, 147, true),
  ];
  const season = await fetchSeason(through, async path => {
    const params = new URL(path, 'https://example.org').searchParams;
    if (params.has('event')) return summaries[params.get('event')];
    return { events: boards[params.get('dates')] };
  }, quiet);

  assert.deepEqual(formatOutputs(season, fitRatings(season)), {
    fit: '72.67|6.02|0.69|0.79|5|6|3|2026-11-01',
    ratings: [
      'Team 1|T1|ACC|1-2|0.01|75.2|75.2|150.3|-0.01|-0.73|-1.0|-0.088|2|5.7|3.0|vs Team 2|-5.0|vs Team 2',
      'Team 2|T2|ACC|2-1|0.72|71.0|70.3|141.3|-0.24|-0.73|5.0|0.201|3|8.0|13.0|vs Team 3|-3.0|at Team 1',
      'Team 3|T3|A-10|2-1|-0.73|71.8|72.5|144.4|0.25|0.25|0.0|0.090|2|18.4|13.0|vs Team 4|-13.0|vs Team 2',
    ].join('\n'),
    slate: 'Team 3|Team 1|0|-6|150\nTeam 2|Team 1|1|0|147',
  });
});

test('opening day handles neutral games, pick-em lines and malformed odds', async () => {
  const odds = [summary('0', '140', true), summary('', 141), summary(-3, 'invalid'), summary(null, 139)];
  const season = await fetchSeason('2026-10-30', async path => {
    if (path.startsWith('scoreboard')) return { events: odds.map((_, id) => event(id, 1, 2, 71, 69)) };
    return odds[Number(path.split('=')[1])];
  }, quiet);
  const output = formatOutputs(season, fitRatings(season));
  assert.equal(output.fit, '70.00|0.00|0.00|0.00|1|4|2|2026-10-30');
  assert.equal(output.slate, 'Team 1|Team 2|1|0|140');
  assert.doesNotMatch(output.ratings, /NaN|Infinity/);
  assert.throws(() => fitRatings({ ...season, games: season.games.slice(1) }), /no lined games/);
});

test('failed scoreboards abort and at most one in ten summary failures is tolerated', async () => {
  const fail = () => { throw new Error('offline'); };
  await assert.rejects(fetchSeason(through, fail, quiet), /offline/);
  const load = count => fetchSeason('2026-10-30', async path => {
    if (path.startsWith('scoreboard')) {
      return { events: Array.from({ length: count }, (_, id) => event(id, 1, 2, 81, 68)) };
    }
    return path === 'summary?event=0' ? fail() : summary(-1, 140);
  }, quiet);
  await assert.rejects(load(9), /failed summaries/);
  assert.equal(fitRatings(await load(10)).gamesLined, 9);
});

test('the dashboard date follows New York midnight on both sides of DST', () => {
  assert.equal(easternDate(new Date('2026-11-01T04:00:00Z')), '2026-11-01');
  assert.equal(easternDate(new Date('2026-11-02T04:59:59Z')), '2026-11-01');
  assert.equal(easternDate(new Date('2026-11-02T05:00:00Z')), '2026-11-02');
});

test('collection counts the first odds provider only when that entry has both lines', async () => {
  const summaries = [
    { pickcenter: [{ spread: 0, overUnder: 134, provider: { name: ' Book A ' } }] },
    summary(-2, 135),
    { pickcenter: [{ spread: 1 }, { spread: 3, overUnder: 140, provider: { name: 'Book B' } }] },
  ];
  const season = await fetchSeason('2026-10-30', async path => {
    if (path.startsWith('scoreboard')) {
      return { events: summaries.map((_, id) => event(id, 1, 2, 71, 69)) };
    }
    return summaries[Number(path.split('=')[1])];
  }, quiet);
  assert.deepEqual(season.providers, { 'Book A': 1, Unspecified: 1 });
  assert.equal(new Date(season.collectedAt).toISOString(), season.collectedAt);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildBracket } from '../docs/bracket.mjs';
import { projectMatchup } from '../docs/matchup.mjs';

function snapshot(date) {
  const load = name => JSON.parse(readFileSync(
    new URL(`../data/${date}/${name}.json`, import.meta.url), 'utf8',
  )).rows;
  return { rows: load('ratings'), fit: load('fit')[0] };
}

const { rows, fit } = snapshot('2026-12-19');
const { opening, regions, finals, champion } = buildBracket(rows, fit);
const entrants = regions.flatMap(r => r.rounds[0].flatMap(game => game.teams));
const field = [...new Set([...entrants, ...opening.flatMap(game => game.teams)])];
const ranks = teams => teams.map(t => t.rk).sort((a, b) => a - b);

test('selects the conference leaders and next 44 teams by rating', () => {
  const leaders = new Set(rows.map(t => t.conf));
  const auto = rows.filter(t => leaders.delete(t.conf));
  const atLarge = rows.filter(t => !auto.includes(t)).slice(0, 44);
  assert.equal(auto.length, 32);
  assert.equal(new Set(field.map(t => t.team)).size, 76);
  assert.deepEqual(ranks(field.filter(t => t.automatic)), ranks(auto));
  assert.deepEqual(ranks(field.filter(t => !t.automatic)), ranks(atLarge));
  for (const [group, automatic] of [[auto, true], [atLarge, false]]) {
    const played = opening.flatMap(g => g.teams).filter(t => t.automatic === automatic);
    assert.deepEqual(ranks(played), ranks(group.slice(-12)));
  }
});

test('each Opening Round game feeds a single corresponding seed slot', () => {
  assert.equal(opening.length, 12);
  assert.equal(entrants.length, 64);
  for (const { teams: [a, b], winner } of opening) {
    assert.equal(a.automatic, b.automatic);
    assert.equal(a.region, b.region);
    assert.equal(a.seed, b.seed);
    assert.deepEqual(entrants.filter(t => t === a || t === b), [winner]);
  }
});

test('regional paths and national semifinals advance the correct teams', () => {
  const order = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
  for (const { rounds, winner, name } of regions) {
    const teams = rounds[0].flatMap(g => g.teams);
    assert.deepEqual(teams.map(t => t.seed), order);
    assert.ok(teams.every(t => t.region === name));
    assert.deepEqual(rounds.map(r => r.length), [8, 4, 2, 1]);
    for (let i = 1; i < rounds.length; i++) {
      assert.deepEqual(rounds[i].flatMap(g => g.teams), rounds[i - 1].map(g => g.winner));
    }
    assert.equal(rounds[3][0].winner, winner);
  }
  assert.deepEqual(finals[0].flatMap(g => g.teams), [0, 3, 1, 2].map(i => regions[i].winner));
  assert.deepEqual(finals[1][0].teams, finals[0].map(g => g.winner));
  assert.equal(champion, finals[1][0].winner);
});

test('all 75 picks use neutral-court projections and eliminate one team each', () => {
  const games = [...opening, ...regions.flatMap(r => r.rounds.flat()), ...finals.flat()];
  assert.equal(games.length, 75);
  const eliminated = new Set();
  for (const { teams: [a, b], winner, pct } of games) {
    const margin = a.adjo + b.adjd - b.adjo - a.adjd;
    const favorite = Math.abs(margin) < 0.05 ? Math.min(a.rk, b.rk) : (margin > 0 ? a.rk : b.rk);
    assert.equal(winner.rk, favorite);
    assert.ok(pct >= 50 && pct <= 100);
    eliminated.add(a === winner ? b : a);
  }
  assert.equal(eliminated.size, 75);
  assert.ok(!eliminated.has(champion));
});

test('site changes preserve totals and shift margins by the fitted home edge', () => {
  const [a, b] = rows;
  const neutral = projectMatchup(a, b, fit);
  assert.equal(neutral.pa, a.adjo + b.adjd - fit.mu);
  assert.equal(neutral.pb, b.adjo + a.adjd - fit.mu);
  for (const [site, edge] of [['a', fit.hca], ['b', -fit.hca]]) {
    const p = projectMatchup(a, b, fit, site);
    assert.ok(Math.abs(p.margin - neutral.margin - edge) < 1e-9);
    assert.ok(Math.abs(p.pa + p.pb - neutral.pa - neutral.pb) < 1e-9);
  }
  assert.ok(projectMatchup(a, a, fit).even);
});

test('the draw follows the snapshot, independent of display order', () => {
  const early = snapshot('2026-12-02');
  assert.equal(buildBracket(early.rows, early.fit).champion.team, 'Duke');
  assert.equal(champion.team, 'Illinois');
  assert.deepEqual(buildBracket([...rows].reverse(), fit).regions, regions);
  assert.throws(() => buildBracket(rows.slice(0, 75), fit), /full 76-team field/);
});

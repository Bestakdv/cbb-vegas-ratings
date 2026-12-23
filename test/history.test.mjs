import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildBracket } from '../docs/bracket.mjs';
import { projectedSeeds, teamHistory } from '../docs/history.mjs';

const team = { team: 'Example', rk: 3, adjem: 23, adjo: 90, adjd: 67 };
const through = '2026-12-22';

test('history sorts by date, skips missing teams and prefers current ratings', () => {
  const history = {
    '2026-12-23': { Example: { rk: 9 } },
    '2026-12-19': { Example: { rk: 5 } },
    '2026-12-17': { Other: { rk: 4 } },
    '2026-12-02': { Example: { rk: 8 } },
    [through]: { Example: { rk: 10 } },
  };
  const points = teamHistory(history, team, through);
  assert.deepEqual(
    points.map((point) => point.rk),
    [8, 5, 3],
  );
  assert.equal(points.at(-1).date, through);
  assert.equal(points.at(-1).adjem, 23);
});

test('a first appearance has only the live point', () => {
  assert.deepEqual(teamHistory({}, team, through), [
    { date: through, rk: 3, adjem: 23, adjo: 90, adjd: 67 },
  ]);
});

test('profile seeds cover all 76 teams, including eliminated Opening Round teams', () => {
  const load = (name) =>
    JSON.parse(
      readFileSync(new URL('../data/2026-12-19/' + name + '.json', import.meta.url), 'utf8'),
    ).rows;
  const bracket = buildBracket(load('ratings'), load('fit')[0]);
  const seeds = projectedSeeds(bracket);
  assert.equal(seeds.size, 76);
  for (const game of bracket.opening) {
    for (const entrant of game.teams) assert.equal(seeds.get(entrant.team), entrant);
  }
  assert.equal(projectedSeeds(null).size, 0);
});

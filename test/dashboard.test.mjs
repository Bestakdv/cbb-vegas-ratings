import assert from 'node:assert/strict';
import test from 'node:test';
import { lineText, sgn } from '../docs/format.mjs';
import { rankConferences, selectTeams, withAtsRanks } from '../docs/rankings.mjs';

const teams = [
  { team: 'North', abbr: 'NU', rk: 1, conf: 'A', record: '4-2', ats: 1, swing: null, adjem: 6 },
  { team: 'South', abbr: 'SU', rk: 2, conf: 'B', record: '6-3', ats: 3, swing: 9, adjem: 2, hitmiss: 1 },
  { team: 'West', abbr: 'WU', rk: 3, conf: 'A', record: '0-0', ats: 3, swing: 9, adjem: -2, hitmiss: 1 },
];

function names(options) {
  return selectTeams(teams, { key: 'rk', direction: 1, search: '', ...options }).map((row) => row.team);
}

test('ATS ranking preserves feed order for ties without modifying source teams', () => {
  assert.deepEqual(
    withAtsRanks(teams).map((row) => row.ats_rk),
    [3, 1, 2],
  );
  assert.ok(teams.every((row) => !('ats_rk' in row)));
});

test('search matches names or abbreviations and combines with conference and Swing filters', () => {
  assert.deepEqual(names({ search: ' su ' }), ['South']);
  assert.deepEqual(names({ search: 'oR' }), ['North']);
  assert.deepEqual(names({ search: 'u', conference: 'A', onlySwing: true }), ['West']);
});

test('missing Swing sorts last and ties follow overall rank in either direction', () => {
  for (const direction of [-1, 1]) {
    assert.deepEqual(names({ key: 'swing', direction }), ['South', 'West', 'North']);
  }
});

test('records distinguish equal win rates and handle teams with no games', () => {
  assert.deepEqual(names({ key: 'record', direction: -1 }), ['South', 'North', 'West']);
});

test('conference averages break ties alphabetically and preserve the best team', () => {
  assert.deepEqual(rankConferences([...teams].reverse()), [
    { conf: 'A', n: 2, avg: 2, best: teams[0] },
    { conf: 'B', n: 1, avg: 2, best: teams[1] },
  ]);
});

test('negative home lines favor home and signed values suppress rounded zero', () => {
  assert.equal(lineText('Home', 'Away', -3), 'Home \u22123.0');
  assert.equal(lineText('Home', 'Away', 3), 'Away \u22123.0');
  assert.equal(lineText('Home', 'Away', -0.04), 'Pick');
  assert.equal(sgn(-0.04, 1), '0.0');
  assert.equal(sgn(null, 1), '-');
});

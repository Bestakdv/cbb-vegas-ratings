import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAbsoluteValue,
  formatDate,
  formatDay,
  formatInteger,
  formatLine,
  formatNumber,
  formatSignedNumber,
} from '../docs/format.mjs';
import { rankConferences, selectTeams, withAtsRanks } from '../docs/rankings.mjs';

const teams = [
  { team: 'North', abbr: 'NU', rk: 1, conf: 'A', record: '4-2', ats: 1, swing: null, adjem: 6 },
  {
    team: 'South',
    abbr: 'SU',
    rk: 2,
    conf: 'B',
    record: '6-3',
    ats: 3,
    swing: 9,
    adjem: 2,
    swing_rk: 2,
    hitmiss: 0,
  },
  {
    team: 'West',
    abbr: 'WU',
    rk: 3,
    conf: 'A',
    record: '0-0',
    ats: 3,
    swing: 9,
    adjem: -2,
    swing_rk: 1,
    hitmiss: 1,
  },
];

function names(options) {
  return selectTeams(teams, { key: 'rk', direction: 1, search: '', ...options }).map(
    (row) => row.team,
  );
}

test('ATS ranking preserves feed order for ties without modifying source teams', () => {
  assert.deepEqual(
    withAtsRanks(teams).map((row) => row.ats_rk),
    [3, 1, 2],
  );
  assert.ok(teams.every((row) => !('ats_rk' in row)));
});

test('search matches names or abbreviations and combines with conference and consistency filters', () => {
  assert.deepEqual(names({ search: ' su ' }), ['South']);
  assert.deepEqual(names({ search: 'oR' }), ['North']);
  assert.deepEqual(names({ search: 'u', conference: 'A', consistency: 'inconsistent' }), ['West']);
});

test('consistency filters split tied values by flag and exclude unranked teams', () => {
  assert.deepEqual(names({ consistency: '' }), ['North', 'South', 'West']);
  assert.deepEqual(names({ consistency: 'consistent' }), ['South']);
  assert.deepEqual(names({ consistency: 'inconsistent' }), ['West']);
  assert.deepEqual(names({ consistency: 'consistent', conference: 'A' }), []);
});

test('missing inconsistency values sort last and ties follow overall rank in either direction', () => {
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
  assert.equal(formatLine('Home', 'Away', -3), 'Home \u22123.0');
  assert.equal(formatLine('Home', 'Away', 3), 'Away \u22123.0');
  assert.equal(formatLine('Home', 'Away', -0.04), 'Pick');
  assert.equal(formatSignedNumber(-0.04, 1), '0.0');
  assert.equal(formatSignedNumber(null, 1), '-');
});

test('numeric labels distinguish missing values, magnitudes and signed margins', () => {
  assert.equal(formatInteger(1234), '1,234');
  assert.equal(formatAbsoluteValue(-2.25, 2), '2.25');
  assert.equal(formatNumber(-2.25, 2), '\u22122.25');
  assert.equal(formatNumber(null, 2), '-');
  assert.equal(formatSignedNumber(NaN, 1), '-');
  assert.equal(formatSignedNumber(0.04, 1), '0.0');
  assert.equal(formatSignedNumber(1.25, 2), '+1.25');
});

test('calendar labels preserve the feed date across daylight saving changes', () => {
  assert.equal(formatDate('2026-11-01'), 'Nov 1, 2026');
  assert.equal(formatDay('2026-11-01'), 'Sun, Nov 1');
});

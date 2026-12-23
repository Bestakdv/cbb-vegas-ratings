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
import { ratingChange, rankConferences, selectTeams, withAtsRanks } from '../docs/rankings.mjs';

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

test('strength uses national ranks before conference filtering', () => {
  const rows = Array.from({ length: 365 }, (_, index) => ({
    rk: index + 1,
    conf: index % 2 ? 'A' : 'B',
  }));
  const select = (strength, conference) =>
    selectTeams(rows, { key: 'rk', direction: 1, search: '', strength, conference });
  for (const size of [25, 50, 100]) {
    assert.deepEqual(select(String(size)), rows.slice(0, size));
  }
  assert.deepEqual(select('bottom100'), rows.slice(-100));
  assert.deepEqual(
    select('25', 'A'),
    rows.slice(0, 25).filter((row) => row.conf === 'A'),
  );
});

test('momentum uses published precision and excludes missing comparisons', () => {
  const baseline = { ratings: { North: 0.58 } };
  const change = (adjem) => ratingChange({ team: 'North', adjem }, baseline);
  assert.equal(ratingChange(teams[1], baseline), null);
  assert.equal(ratingChange(teams[0], null), null);
  const rows = [1.08, 1.07, 0.09, 0.08].map((value, index) => ({
    rk: index + 1,
    change: change(value),
  }));
  rows.push({ rk: 5, change: null });
  const select = (momentum) =>
    selectTeams(rows, { key: 'rk', direction: 1, search: '', momentum }).map((row) => row.rk);
  assert.deepEqual(select('rising'), [1]);
  assert.deepEqual(select('stable'), [2, 3]);
  assert.deepEqual(select('falling'), [4]);
});

test('market performance respects the ATS sign and requires lined finals', () => {
  const rows = [0.1, -0.1, 0, 0].map((ats, index) => ({
    rk: index + 1,
    ats,
    lined: index === 3 ? 0 : 5,
    change: 0.6,
  }));
  const select = (market, momentum) =>
    selectTeams(rows, { key: 'rk', direction: 1, search: '', market, momentum });
  assert.deepEqual(select('over', 'rising'), [rows[0]]);
  assert.deepEqual(select('under'), [rows[1]]);
  assert.deepEqual(select('even'), [rows[2]]);
  assert.deepEqual(select('over', 'falling'), []);
});

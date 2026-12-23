import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonRows, rankPercentile } from '../docs/comparison.mjs';

test('published rank maps to a rounded share of the other teams ranked below', () => {
  assert.equal(rankPercentile(1, 365), 100);
  assert.equal(rankPercentile(183, 365), 50);
  assert.equal(rankPercentile(365, 365), 0);
  assert.equal(rankPercentile(2, 4), 67);
});

test('missing or invalid ranks never produce a bar', () => {
  for (const rank of [undefined, null, 0, -1, 2.5, 366]) {
    assert.equal(rankPercentile(rank, 365), null);
  }
  assert.equal(rankPercentile(1, 1), null);
});

test('comparison uses national ranks, including lower-is-better defense and rounded ties', () => {
  const team = { adjem: 4, rk: 2, adjo: 70, adjo_rk: 3, adjd: 66, adjd_rk: 1, sos: -1, sos_rk: 4 };
  const other = { ...team, adjo_rk: 2, adjd: 72, adjd_rk: 4, sos: null };
  const rows = comparisonRows(team, other, 4);
  assert.deepEqual(
    rows.map((row) => row.left.rank),
    [2, 3, 1, 4],
  );
  assert.deepEqual(
    rows.map((row) => row.left.value),
    ['+4.00', '70.0', '66.0', '\u22121.00'],
  );
  assert.equal(rows[1].left.percentile, 33);
  assert.equal(rows[1].right.percentile, 67);
  assert.equal(rows[2].left.percentile, 100);
  assert.equal(rows[2].right.percentile, 0);
  assert.equal(rows[3].right.percentile, null);
});

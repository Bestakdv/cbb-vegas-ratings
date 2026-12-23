import assert from 'node:assert/strict';
import test from 'node:test';
import { biggestMovers } from '../docs/rankings.mjs';

test('includes both thresholds and excludes stable or missing changes', () => {
  const rows = [0.5, -0.5, -0.49, 0.49, 0, null, undefined, NaN, Infinity, -Infinity].map(
    (change, index) => ({ change, rk: index + 1 }),
  );
  assert.deepEqual(biggestMovers(rows), { risers: [rows[0]], fallers: [rows[1]] });
});

test('orders each direction by magnitude and breaks cutoff ties by national rank', () => {
  for (const sign of [1, -1]) {
    const rows = Object.freeze(
      [1, 3, 2, 1, 4, 5]
        .map((value, index) => Object.freeze({ change: sign * value, rk: index + 1 }))
        .reverse(),
    );
    const { risers, fallers } = biggestMovers(rows);
    const ranked = sign > 0 ? risers : fallers;
    assert.deepEqual(
      ranked.map((row) => row.rk),
      [6, 5, 2, 3, 1],
    );
    assert.deepEqual(sign > 0 ? fallers : risers, []);
  }
});

test('an empty comparison has no movers', () => {
  assert.deepEqual(biggestMovers([]), { risers: [], fallers: [] });
});

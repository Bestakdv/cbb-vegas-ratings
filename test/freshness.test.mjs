import assert from 'node:assert/strict';
import test from 'node:test';
import { coverageLabel, providerLabel, refreshLabel } from '../docs/freshness.mjs';

test('Eastern labels distinguish collection and saved time across midnight and DST', () => {
  assert.match(
    refreshLabel({ collected_at: '2026-07-02T01:30:10Z' }),
    /Jul 1, 2026.*9:30:10 PM EDT/,
  );
  assert.match(
    refreshLabel({ saved_at: '2026-12-23T18:31:48Z' }),
    /Snapshot saved Dec 23, 2026.*1:31:48 PM EST/,
  );
  for (const value of [undefined, {}, { collected_at: 'invalid' }]) {
    assert.equal(refreshLabel(value), 'Refresh time unavailable');
  }
});

test('coverage uses game totals and rejects inconsistent provider counts', () => {
  const fit = { games_lined: 3, games_all: 7 };
  assert.equal(coverageLabel(fit), '42.9% coverage');
  assert.equal(coverageLabel({ games_all: 0 }), 'Coverage unavailable');
  assert.match(providerLabel(fit), /unavailable/);
  fit.refresh = { providers: { Unspecified: 1, Example: 2 } };
  assert.match(providerLabel(fit), /Example \(2\), Unspecified \(1\)/);
  fit.games_lined = 2;
  assert.match(providerLabel(fit), /unavailable/);
});

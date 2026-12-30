// Run with Node 20+ before build.py. No output is written until the full fit succeeds.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { easternDate, fetchSeason, lineHistory, SEASON_START } from './espn.mjs';
import { fitRatings } from './model.mjs';
import { formatOutputs } from './ratings.mjs';

const season = await fetchSeason(easternDate());
const model = fitRatings(season);
const outputs = formatOutputs(season, model);

const archive = new URL(`../data/lines-${SEASON_START.slice(0, 4)}.jsonl`, import.meta.url);
const previous = existsSync(archive) ? readFileSync(archive, 'utf8').trim().split('\n').map(JSON.parse) : [];
const lines = lineHistory(season, previous);
writeFileSync(archive, lines.map(row => JSON.stringify(row)).join('\n') + '\n');
console.error(`Archived lines for ${lines.length} games`);

for (const [name, contents] of Object.entries(outputs)) {
  writeFileSync(new URL(`../${name}_raw.txt`, import.meta.url), contents);
}
// Keep provenance separate so the original eight-field fit remains readable.
writeFileSync(
  new URL('../refresh_raw.txt', import.meta.url),
  JSON.stringify({ fit: outputs.fit, collected_at: season.collectedAt, providers: season.providers }),
);
console.error(`fit: ${outputs.fit}`);
console.error(`Wrote raw files for ${model.d1.length} teams through ${season.through}`);

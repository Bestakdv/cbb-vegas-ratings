import { projectMatchup } from './matchup.mjs';

const REGIONS = ['East', 'South', 'Midwest', 'West'];
const SEED_ORDER = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
const AUTOMATIC = 32;
const AT_LARGE = 44;
const OPENING_PER_BID = 12;

function selectField(rows) {
  const conferences = new Set();
  const automatic = [], atLarge = [];
  for (const row of [...rows].sort((a, b) => a.rk - b.rk)) {
    if (conferences.has(row.conf)) {
      if (atLarge.length < AT_LARGE) atLarge.push({ ...row, automatic: false });
    } else {
      conferences.add(row.conf);
      automatic.push({ ...row, automatic: true });
    }
  }
  if (automatic.length !== AUTOMATIC || atLarge.length !== AT_LARGE) {
    throw new Error('This projection needs 32 conferences and a full 76-team field.');
  }
  return [automatic, atLarge];
}

// Collapse each Opening Round pairing into a single first-round seed slot.
// Work up from the last bid, preferring the nearest non-conference opponent.
function makeSlots(teams) {
  const slots = teams.slice(0, -OPENING_PER_BID).map(team => [team]);
  const remaining = teams.slice(-OPENING_PER_BID).reverse();
  while (remaining.length) {
    const last = remaining.shift();
    const index = remaining.findIndex(t => t.conf !== last.conf);
    const [opponent] = remaining.splice(Math.max(index, 0), 1);
    slots.push([opponent, last]);
  }
  return slots;
}

function permutations(items) {
  if (!items.length) return [[]];
  return items.flatMap(item =>
    permutations(items.filter(other => other !== item)).map(rest => [item, ...rest]));
}

const placements = permutations(REGIONS.map((_, i) => i));
const pod = seed => Math.floor(SEED_ORDER.indexOf(seed) / 4);

// Evaluate all 24 placements on each seed line. Preserve the snake order
// when possible, prioritizing separation in the first game, then the pod.
function placementCost(region, slot, seed) {
  let cost = 0;
  for (const prior of region) {
    if (!prior.some(a => slot.some(b => a.conf === b.conf))) continue;
    const other = prior[0].seed;
    if (seed + other === 17) cost += 1000;
    else if (pod(seed) === pod(other) || seed <= 4) cost += 20;
  }
  return cost;
}

function seedRegions(slots) {
  const regions = REGIONS.map(() => []);
  slots.sort((a, b) => a[0].rk - b[0].rk);
  for (let seed = 1; seed <= 16; seed++) {
    const line = slots.slice(4 * (seed - 1), 4 * seed);
    if (seed % 2 === 0) line.reverse();
    const costs = regions.map((region, i) => line.map((slot, j) =>
      placementCost(region, slot, seed) + Math.abs(i - j)));
    const cost = order => order.reduce((sum, index, i) => sum + costs[i][index], 0);
    const best = placements.reduce((a, b) => cost(a) <= cost(b) ? a : b);
    best.forEach((index, i) => {
      regions[i].push(line[index].map(t => ({ ...t, seed, region: REGIONS[i] })));
    });
  }
  return regions;
}

function play(a, b, fit) {
  const { margin, pct, even } = projectMatchup(a, b, fit);
  const aWins = even ? a.rk < b.rk : margin > 0;
  const winner = aWins ? a : b;
  return { teams: [a, b], winner, pct };
}

function playRounds(teams, fit) {
  const rounds = [];
  while (teams.length > 1) {
    const games = [];
    for (let i = 0; i < teams.length; i += 2) {
      games.push(play(teams[i], teams[i + 1], fit));
    }
    rounds.push(games);
    teams = games.map(game => game.winner);
  }
  return rounds;
}

export function buildBracket(rows, fit) {
  const slots = selectField(rows).flatMap(makeSlots);
  const opening = [];
  const regions = seedRegions(slots).map((seeds, i) => {
    const entrants = SEED_ORDER.map(seed => {
      const [a, b] = seeds[seed - 1];
      if (!b) return a;
      const game = play(a, b, fit);
      opening.push(game);
      return game.winner;
    });
    const rounds = playRounds(entrants, fit);
    return { name: REGIONS[i], rounds, winner: rounds.at(-1)[0].winner };
  });
  // Pair the regions of the first and fourth overall seeds in the semifinal.
  const finals = playRounds([0, 3, 1, 2].map(i => regions[i].winner), fit);
  return { opening, regions, finals, champion: finals.at(-1)[0].winner };
}

const RIDGE = 0.1;
const DECAY = 0.45;

function squareMatrix(size) {
  return Array.from({ length: size }, () => new Float64Array(size));
}

// Solve A x = b by factoring A = L L^T, then solving the two triangular systems.
function solveCholesky(matrix, rhs) {
  const size = rhs.length;
  const lower = squareMatrix(size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col <= row; col++) {
      let value = matrix[row][col];
      for (let k = 0; k < col; k++) value -= lower[row][k] * lower[col][k];
      lower[row][col] = row === col ? Math.sqrt(value) : value / lower[col][col];
    }
  }

  const intermediate = new Float64Array(size);
  for (let row = 0; row < size; row++) {
    let value = rhs[row];
    for (let k = 0; k < row; k++) value -= lower[row][k] * intermediate[k];
    intermediate[row] = value / lower[row][row];
  }

  const solution = new Float64Array(size);
  for (let row = size - 1; row >= 0; row--) {
    let value = intermediate[row];
    for (let k = row + 1; k < size; k++) value -= lower[k][row] * solution[k];
    solution[row] = value / lower[row][row];
  }
  return solution;
}

function estimateCoefficients(ids, games) {
  const count = ids.length;
  const index = Object.fromEntries(ids.map((id, position) => [id, position]));
  // Parameter blocks: offense, defensive weakness, scoring baseline, home advantage.
  const baseline = 2 * count;
  const site = baseline + 1;
  const matrix = squareMatrix(site + 1);
  const rhs = new Float64Array(site + 1);

  function addScore(team, opponent, edge, points, weight) {
    const terms = [[index[team], 1], [count + index[opponent], 1], [baseline, 1], [site, edge]];
    for (const [row, x] of terms) {
      rhs[row] += weight * x * points;
      for (const [col, y] of terms) matrix[row][col] += weight * x * y;
    }
  }

  const lastDay = Math.max(...games.map(game => game.day));
  for (const { day, home, away, neutral, spread, total } of games) {
    const weight = lastDay === 0 ? 1 : (1 - DECAY) + DECAY * (day / lastDay);
    const edge = neutral ? 0 : 0.5;
    addScore(home, away, edge, (total - spread) / 2, weight);
    addScore(away, home, -edge, (total + spread) / 2, weight);
  }
  for (let i = 0; i < baseline; i++) matrix[i][i] += RIDGE;
  matrix[site][site] += 1e-6; // Keep all-neutral schedules solvable.
  const coefficients = solveCholesky(matrix, rhs);
  return {
    offense: id => coefficients[index[id]],
    defense: id => coefficients[count + index[id]],
    baseline: coefficients[baseline],
    hca: coefficients[site],
  };
}

export function fitRatings({ teams, games }) {
  const lined = games.filter(game => game.spread != null);
  if (!lined.length) throw new Error('Refusing to fit: no lined games');
  const ids = Object.keys(teams);
  const d1 = ids.filter(id => teams[id].conf);
  if (!d1.length) throw new Error('Refusing to fit: no Division I teams');

  // All opponents enter the solve. Only D1 teams define the published average.
  const raw = estimateCoefficients(ids, lined);
  const meanOffense = d1.reduce((sum, id) => sum + raw.offense(id), 0) / d1.length;
  const meanDefense = d1.reduce((sum, id) => sum + raw.defense(id), 0) / d1.length;
  const offense = id => raw.offense(id) - meanOffense;
  const defense = id => raw.defense(id) - meanDefense;
  const mu = raw.baseline + meanOffense + meanDefense;
  const hca = raw.hca;

  let spreadError = 0;
  let totalError = 0;
  for (const game of lined) {
    const edge = game.neutral ? 0 : hca / 2;
    const home = mu + offense(game.home) + defense(game.away) + edge;
    const away = mu + offense(game.away) + defense(game.home) - edge;
    spreadError += (away - home - game.spread) ** 2;
    totalError += (home + away - game.total) ** 2;
  }
  return {
    d1, mu, hca, offense, defense,
    efficiency: id => offense(id) - defense(id),
    gamesLined: lined.length,
    rmseSpread: Math.sqrt(spreadError / lined.length),
    rmseTotal: Math.sqrt(totalError / lined.length),
  };
}

import { $, el } from './dom.js';
import { buildBracket } from './bracket.mjs';

const REGIONAL_ROUNDS = ['Round of 64', 'Round of 32', 'Sweet 16', 'Elite Eight'];
const FINAL_ROUNDS = ['Final Four', 'Championship'];

function teamRow(team, game) {
  const won = game.winner === team;
  return el('span', { className: won ? 'entrant winner' : 'entrant' }, [
    el('span', { className: 'seed', text: team.seed }),
    el('span', { className: 'entrant-name', text: team.team }),
    team.automatic ? el('span', { className: 'aq', text: 'AQ' }) : null,
    won ? el('span', { className: 'pick', text: '✓' }) : null,
    el('span', { className: 'odds', text: (won ? game.pct : 100 - game.pct).toFixed(1) + '%' }),
  ]);
}

function gameButton(game, compareTeams) {
  const [a, b] = game.teams;
  const label = game.teams.map(t =>
    `Seed ${t.seed} ${t.team}, ${t.conf}, ${t.record}, ${t.automatic ? 'automatic' : 'at-large'}`);
  const title = `${label.join(' vs. ')}. ${game.winner.team} favored at ${game.pct.toFixed(1)}%. Compare teams`;
  const button = el('button', {
    type: 'button', className: 'game', title, attrs: { 'aria-label': title },
  }, game.teams.map(t => teamRow(t, game)));
  button.addEventListener('click', () => compareTeams(a, b));
  return button;
}

function openingRound(games, compareTeams) {
  const groups = [false, true].map(automatic => {
    const entries = games.filter(g => g.winner.automatic === automatic)
      .sort((a, b) => a.winner.seed - b.winner.seed);
    return el('section', {}, [
      el('h3', { text: automatic ? 'Automatic qualifiers' : 'At-large bids' }),
      el('div', { className: 'opening-games' }, entries.map(game => el('div', {}, [
        el('p', { text: `${game.winner.region} · No. ${game.winner.seed} seed` }),
        gameButton(game, compareTeams),
      ]))),
    ]);
  });
  return el('div', { className: 'opening' }, groups);
}

function tree(rounds, labels, compareTeams) {
  const columns = rounds.map((games, i) => el('section', { className: 'round' }, [
    el('h3', { text: labels[i] }),
    el('div', { className: 'pairings' }, games.map(game =>
      el('div', { className: 'slot' }, [gameButton(game, compareTeams)]))),
  ]));
  const picker = el('select', { attrs: { 'aria-label': 'Round' } },
    labels.map(text => el('option', { text })));
  function showRound() {
    columns.forEach((column, i) => column.classList.toggle('current', i === picker.selectedIndex));
  }
  picker.addEventListener('change', showRound);
  showRound();
  return el('div', { className: rounds.length === 2 ? 'tree finals' : 'tree' }, [picker, ...columns]);
}

export function initBracket(rows, fit, compareTeams) {
  let bracket;
  try {
    bracket = buildBracket(rows, fit);
  } catch (error) {
    $('field-note').textContent = `Projection unavailable. ${error.message}`;
    console.error(error);
    return;
  }
  const { opening, regions, finals, champion } = bracket;
  $('champion-name').textContent = champion.team;
  $('champion').hidden = false;
  $('bracket-view').hidden = false;

  const views = [
    { name: 'Opening Round', render: () => openingRound(opening, compareTeams) },
    ...regions.map(region => ({
      name: region.name, render: () => tree(region.rounds, REGIONAL_ROUNDS, compareTeams),
    })),
    { name: 'Final Four', render: () => tree(finals, FINAL_ROUNDS, compareTeams) },
  ];
  const buttons = views.map((view, i) => {
    const button = el('button', { type: 'button', text: view.name, attrs: { 'aria-controls': 'draw' } });
    button.addEventListener('click', () => display(i));
    return button;
  });
  function display(index) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    $('draw').replaceChildren(views[index].render());
  }
  $('stages').replaceChildren(...buttons);
  display(1);
  return bracket;
}

const { loadGamePack } = require('../../framework/config/loadGamePack');
const { createGame, processCommand, runAITurn, checkWinner } = require('../../framework/engine/gameEngine');

function buildDeck(pack) {
  const ids = pack.cards.allCards.filter(c => c.type === 'minion').slice(0, 15).map(c => c.id);
  const cardIds = [];
  for (const id of ids) cardIds.push(id, id);
  return pack.cards.buildDeckFromCardIds(cardIds);
}

function playFullGame(seed) {
  const pack = loadGamePack('crimsonfront');
  const deck = buildDeck(pack);
  let state = createGame(pack, { seed, player1: { deck }, player2: { deck } });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  let guard = 200;
  while (state.winner === null && guard-- > 0) {
    state = runAITurn(state, 'hard');
    if (state.winner !== null) break;
    const w = checkWinner(state);
    if (w !== null) { state.winner = w; break; }
  }
  return state;
}

test('AI vs AI（hard）在 maxTurns 内产出合法终局', () => {
  const state = playFullGame(2024);
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
  expect(state.turn).toBeLessThanOrEqual(state.maxTurns + 1);
});

test('AI vs AI 确定性：同 seed 两次跑出相同 winner', () => {
  const a = playFullGame(777);
  const b = playFullGame(777);
  expect(a.winner).toBe(b.winner);
});

test('AI vs AI 多 seed 冒烟：均能终局无异常', () => {
  for (const seed of [1, 50, 999]) {
    const state = playFullGame(seed);
    expect(state.winner === null).toBe(false);
  }
});

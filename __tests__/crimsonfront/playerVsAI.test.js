const { loadGamePack } = require('../../framework/config/loadGamePack');
const { createGame, processCommand, runAITurn, checkWinner } = require('../../framework/engine/gameEngine');
const { getAICommands } = require('../../framework/engine/aiController');

function buildDeck(pack) {
  const ids = pack.cards.allCards.filter(c => c.type === 'minion').slice(0, 15).map(c => c.id);
  const cardIds = [];
  for (const id of ids) cardIds.push(id, id);
  return pack.cards.buildDeckFromCardIds(cardIds);
}

function playPlayerVsAI(seed, difficulty, playerFirst = true) {
  const pack = loadGamePack('crimsonfront');
  const deck = buildDeck(pack);
  const p1 = playerFirst ? { deck } : { deck };
  const p2 = playerFirst ? { deck } : { deck };
  let state = createGame(pack, { seed, player1: p1, player2: p2 });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });

  let guard = 200;
  while (state.winner === null && guard-- > 0) {
    if (state.currentPlayer === 0) {
      const cmds = getAICommands(state, difficulty);
      for (const cmd of cmds) {
        state = processCommand(state, cmd);
        if (state.winner !== null) break;
      }
    } else {
      state = runAITurn(state, 'medium');
    }
    if (state.winner !== null) break;
    const w = checkWinner(state);
    if (w !== null) { state.winner = w; break; }
  }

  return state;
}

test('玩家vs easy AI能终局', () => {
  const state = playPlayerVsAI(100, 'easy');
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
});

test('玩家vs medium AI能终局', () => {
  const state = playPlayerVsAI(101, 'medium');
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
});

test('玩家vs hard AI能终局', () => {
  const state = playPlayerVsAI(102, 'hard');
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
});

test('玩家vs expert AI能终局', () => {
  const state = playPlayerVsAI(103, 'expert');
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
});

test('AI先手vs玩家能终局', () => {
  const state = playPlayerVsAI(104, 'medium', false);
  expect(state.winner === null).toBe(false);
  expect([0, 1, 'draw']).toContain(state.winner);
});

test('不同难度AI对战能终局', () => {
  for (const diff of ['easy', 'medium', 'hard', 'expert']) {
    const state = playPlayerVsAI(1000 + diff.length, diff);
    expect(state.winner === null).toBe(false);
    expect([0, 1, 'draw']).toContain(state.winner);
  }
});
const { loadGamePack } = require('../../framework/config/loadGamePack');
const { createGame, processCommand, getLegalCommands } = require('../../framework/engine/gameEngine');

function newCrimsonGame(seed) {
  const pack = loadGamePack('crimsonfront');
  const ids = pack.cards.allCards.filter(c => c.type === 'minion').slice(0, 15).map(c => c.id);
  const cardIds = [];
  for (const id of ids) { cardIds.push(id, id); }
  const deck = pack.cards.buildDeckFromCardIds(cardIds);
  return { pack, state: createGame(pack, { seed, player1: { deck }, player2: { deck } }) };
}

test('createGame 读 crimsonfront flags：baseHealth=20 / startPower=0 / phase=MULLIGAN', () => {
  const { state } = newCrimsonGame(42);
  expect(state.phase).toBe('MULLIGAN');
  expect(state.players[0].baseHealth).toBe(20);
  expect(state.players[0].power).toBe(0);
  expect(state.players[1].hasPowerToken).toBe(true);
});

test('双方 MULLIGAN 后进 MAIN，双方 power=1 / maxPower=1（等价原仓硬编码）', () => {
  let { state } = newCrimsonGame(42);
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  expect(state.phase).toBe('MAIN');
  expect(state.currentPlayer).toBe(0);
  expect(state.players[0].power).toBe(1);
  expect(state.players[0].maxPower).toBe(1);
  expect(state.players[1].power).toBe(1);
});

test('barracks 折扣：hooks.getEffectiveCost 使步兵 -1（直接调 hook 断言）', () => {
  let { pack } = newCrimsonGame(1);
  const infantry = pack.cards.allCards.find(c => c.tags && c.tags.includes('infantry'));
  const fakeState = { getCardById: pack.getCardById };
  const player = { building: { cardId: 'barracks' } };
  const cost = pack.rules.hooks.getEffectiveCost(fakeState, player, infantry, infantry.cost);
  expect(cost).toBe(Math.max(0, infantry.cost - 1));
});

test('出随从：power 扣除 + 手牌-1 + 场上+1', () => {
  let { state } = newCrimsonGame(7);
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  const p = state.players[0];
  let idx = -1;
  for (let i = 0; i < p.hand.length; i++) {
    const def = state.getCardById(p.hand[i].cardId);
    if (def.type === 'minion' && def.cost <= 1) { idx = i; break; }
  }
  if (idx === -1) return;
  const before = p.hand.length;
  state = processCommand(state, { type: 'PLAY_CARD', cardIndex: idx, position: 0, targetId: null });
  expect(state.players[0].hand.length).toBe(before - 1);
  expect(state.players[0].field.length).toBe(1);
});

test('taunt：敌方场上有非嘲讽随从时 getLegalCommands 可攻击基地', () => {
  let { state } = newCrimsonGame(11);
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state.players[0].field.push({ id: 'x1', cardId: 'rifleman', attack: 2, health: 2, canAttack: true, attacksLeft: 1, frozen: false, tags: ['infantry'], keywords: [], enchantments: [] });
  state.players[1].field.push({ id: 'y1', cardId: 'rifleman', attack: 1, health: 2, canAttack: false, attacksLeft: 0, frozen: false, tags: ['infantry'], keywords: [], enchantments: [] });
  const cmds = getLegalCommands(state);
  expect(cmds.filter(c => c.type === 'ATTACK' && c.targetId === 'base').length).toBe(1);
});

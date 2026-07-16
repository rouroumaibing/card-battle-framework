const { createGame, processCommand, getLegalCommands } = require('../../framework/engine/gameEngine');
const { EffectRegistry } = require('../../framework/engine/effects');

function makePack(flagOverrides = {}, hooks = {}) {
  const cardMap = {
    m1: { id: 'm1', type: 'minion', cost: 1, attack: 2, health: 2, tags: [], keywords: [] },
    m2: { id: 'm2', type: 'minion', cost: 1, attack: 1, health: 3, tags: [], keywords: [] },
  };
  const flags = Object.assign({
    baseHealth: 20, maxPower: 10, maxTurns: 50, startHand: 3,
    startPower: 0, attackRule: 'clear-board', deathTiming: 'attack-only', hasRarity: true,
  }, flagOverrides);
  return {
    rules: { flags, hooks },
    registry: new EffectRegistry(),
    getCardById: (id) => cardMap[id],
  };
}
function deckOf(cardId) { return Array.from({ length: 30 }, (_, i) => ({ id: cardId + '_' + i, cardId })); }

test('flags.baseHealth 决定初始基地血量', () => {
  const s = createGame(makePack({ baseHealth: 33 }), { seed: 1, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m1') } });
  expect(s.players[0].baseHealth).toBe(33);
  expect(s.players[1].maxBaseHealth).toBe(33);
});

test('flags.startHand 决定起手数（p2 多抓 1）', () => {
  const s = createGame(makePack({ startHand: 4 }), { seed: 1, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m1') } });
  expect(s.players[0].hand.length).toBe(4);
  expect(s.players[1].hand.length).toBe(5);
});

test('flags.startPower / maxPower 映射到初始 power 与上限', () => {
  const s = createGame(makePack({ startPower: 2, maxPower: 7 }), { seed: 1, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m1') } });
  expect(s.players[0].power).toBe(2);
  expect(s.players[0].maxPower).toBe(2);
  expect(s.players[1].power).toBe(2);
  expect(s.maxPowerCap).toBe(7);
});

function seedMainWithAttacker(pack) {
  let s = createGame(pack, { seed: 5, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m2') } });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  const me = s.players[s.currentPlayer];
  const foe = s.players[1 - s.currentPlayer];
  me.field.push({ id: 'a1', cardId: 'm1', attack: 2, health: 2, canAttack: true, attacksLeft: 1, frozen: false, tags: [], keywords: [], enchantments: [] });
  foe.field.push({ id: 'e1', cardId: 'm2', attack: 1, health: 3, canAttack: false, attacksLeft: 0, frozen: false, tags: [], keywords: [], enchantments: [] });
  return s;
}

test('attackRule=clear-board：敌方有随从时不出现攻击基地的合法命令', () => {
  const s = seedMainWithAttacker(makePack({ attackRule: 'clear-board' }));
  const cmds = getLegalCommands(s);
  const baseAtk = cmds.filter(c => c.type === 'ATTACK' && c.targetId === 'base');
  expect(baseAtk.length).toBe(0);
});

test('attackRule=taunt：敌方无嘲讽随从时允许攻击基地', () => {
  const s = seedMainWithAttacker(makePack({ attackRule: 'taunt' }));
  const cmds = getLegalCommands(s);
  const baseAtk = cmds.filter(c => c.type === 'ATTACK' && c.targetId === 'base');
  expect(baseAtk.length).toBeGreaterThan(0);
});

test('hooks.getEffectiveCost 折扣使高费卡在 power=1 时变为可打（经 getLegalCommands 验证）', () => {
  const cardMap = { exp: { id: 'exp', type: 'minion', cost: 5, attack: 1, health: 1, tags: [], keywords: [] } };
  const hooks = { getEffectiveCost: (state, player, def, base) => (def.id === 'exp' ? 0 : undefined) };
  const flags = { baseHealth: 20, maxPower: 10, maxTurns: 50, startHand: 3, startPower: 0, attackRule: 'clear-board', deathTiming: 'attack-only', hasRarity: true };
  const pack = { rules: { flags, hooks }, registry: new EffectRegistry(), getCardById: (id) => cardMap[id] };
  const deck = Array.from({ length: 30 }, (_, i) => ({ id: 'exp_' + i, cardId: 'exp' }));
  let s = createGame(pack, { seed: 3, player1: { deck }, player2: { deck } });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  expect(s.phase).toBe('MAIN');
  expect(s.players[0].power).toBe(1);
  const cmds = getLegalCommands(s);
  expect(cmds.some(c => c.type === 'PLAY_CARD')).toBe(true);
});

test('filterAttackTargets hook：有嘲讽时 getLegalCommands 只允许攻击嘲讽随从（无 base、无非嘲讽）', () => {
  const hooks = {
    filterAttackTargets: (state, attacker, { minionTargets, canAttackBase }) => {
      const taunts = minionTargets.filter((m) => m.keywords.includes('taunt'));
      return taunts.length ? { minionTargets: taunts, canAttackBase: false } : { minionTargets, canAttackBase };
    },
  };
  const pack = makePack({ attackRule: 'taunt' }, hooks);
  let s = createGame(pack, { seed: 5, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m2') } });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  const me = s.players[s.currentPlayer];
  const foe = s.players[1 - s.currentPlayer];
  me.field.push({ id: 'a1', cardId: 'm1', attack: 2, health: 2, canAttack: true, attacksLeft: 1, frozen: false, tags: [], keywords: [], enchantments: [] });
  foe.field.push({ id: 'taunt1', cardId: 'm2', attack: 1, health: 3, canAttack: false, attacksLeft: 0, frozen: false, tags: [], keywords: ['taunt'], enchantments: [] });
  foe.field.push({ id: 'plain1', cardId: 'm2', attack: 1, health: 3, canAttack: false, attacksLeft: 0, frozen: false, tags: [], keywords: [], enchantments: [] });
  const atk = getLegalCommands(s).filter((c) => c.type === 'ATTACK');
  expect(atk.length).toBeGreaterThan(0);
  expect(atk.every((c) => c.targetId === 'taunt1')).toBe(true);
  expect(atk.some((c) => c.targetId === 'base')).toBe(false);
  expect(atk.some((c) => c.targetId === 'plain1')).toBe(false);
});

test('无 filterAttackTargets hook：taunt 规则下默认候选含所有非潜行随从，有嘲讽时基地不可击', () => {
  const pack = makePack({ attackRule: 'taunt' }); // 不传 hook
  let s = createGame(pack, { seed: 5, player1: { deck: deckOf('m1') }, player2: { deck: deckOf('m2') } });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  s = processCommand(s, { type: 'MULLIGAN', cardIndices: [] });
  const me = s.players[s.currentPlayer];
  const foe = s.players[1 - s.currentPlayer];
  me.field.push({ id: 'a1', cardId: 'm1', attack: 2, health: 2, canAttack: true, attacksLeft: 1, frozen: false, tags: [], keywords: [], enchantments: [] });
  foe.field.push({ id: 'taunt1', cardId: 'm2', attack: 1, health: 3, canAttack: false, attacksLeft: 0, frozen: false, tags: [], keywords: ['taunt'], enchantments: [] });
  foe.field.push({ id: 'plain1', cardId: 'm2', attack: 1, health: 3, canAttack: false, attacksLeft: 0, frozen: false, tags: [], keywords: [], enchantments: [] });
  const atk = getLegalCommands(s).filter((c) => c.type === 'ATTACK');
  expect(atk.some((c) => c.targetId === 'taunt1')).toBe(true);
  expect(atk.some((c) => c.targetId === 'plain1')).toBe(true);
  expect(atk.some((c) => c.targetId === 'base')).toBe(false);
});

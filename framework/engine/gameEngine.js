const { SeededRNG } = require('./rng');

let minionIdCounter = 0;

// PARAM: cloneState 保留 rng/rules/effects/getCardById 引用（不深拷贝函数与 registry）
function cloneState(state) {
  const { rng, rules, effects, getCardById } = state;
  const cloned = JSON.parse(
    JSON.stringify({ ...state, rng: null, rules: null, effects: null, getCardById: null })
  );
  cloned.rng = rng;
  cloned.rules = rules;
  cloned.effects = effects;
  cloned.getCardById = getCardById;
  return cloned;
}

function createMinion(state, card, ownerId) {
  const def = state.getCardById(card.cardId);
  return {
    id: `minion_${minionIdCounter++}`,
    cardId: card.cardId,
    attack: def.attack || 0,
    health: def.health || 1,
    maxHealth: def.health || 1,
    canAttack: false,
    attacksLeft: 0,
    tags: def.tags ? [...def.tags] : [],
    keywords: def.keywords ? [...def.keywords] : [],
    enchantments: [],
    bombTimer: null,
    controlledBy: null,
    frozen: false,
    ownerId,
  };
}

function createBuilding(state, card, ownerId) {
  const def = state.getCardById(card.cardId);
  return {
    id: `building_${minionIdCounter++}`,
    cardId: card.cardId,
    health: def.health || 1,
    maxHealth: def.health || 1,
    ownerId,
  };
}

// PARAM: 费用折扣走 rules.hooks.getEffectiveCost，引擎只留默认 baseCost
function getEffectiveCost(state, card, player) {
  const def = state.getCardById(card.cardId);
  const base = def.cost;
  const hook = state.rules.hooks.getEffectiveCost;
  const hooked = hook ? hook(state, player, def, base) : undefined;
  return hooked != null ? hooked : base;
}

// PARAM: 攻击基地前提由 flags.attackRule 决定
function canAttackBase(state, opponent) {
  switch (state.rules.flags.attackRule) {
    case 'taunt':
      return !opponent.field.some((m) => m.keywords.includes('taunt'));
    case 'clear-board':
    default:
      return opponent.field.length === 0;
  }
}

// PARAM: 可选攻击目标校验 hook（默认放行；stealth 由 keyword 逻辑另行拦截）
function canAttackTarget(state, attacker, target) {
  const hook = state.rules.hooks.canAttackTarget;
  if (hook && hook(state, attacker, target) === false) return false;
  return true;
}

// PARAM: 计算某攻击者的合法目标（默认候选 = 非潜行敌方随从 + 由 attackRule 决定的基地可击性）；
//        rules.hooks.filterAttackTargets 可精炼候选（缺省则原样返回）。handleAttack 与 getLegalCommands 共用此单一路径。
function computeAttackTargets(state, attacker) {
  const opponent = state.players[1 - state.currentPlayer];
  const minionTargets = opponent.field.filter((m) => !m.keywords.includes('stealth'));
  const canAttackBaseNow = canAttackBase(state, opponent);
  let result = { minionTargets, canAttackBase: canAttackBaseNow };
  const hook = state.rules.hooks.filterAttackTargets;
  if (hook) result = hook(state, attacker, result) || result;
  return result;
}

function processDeaths(state) {
  for (let p = 0; p < 2; p++) {
    const player = state.players[p];
    const dead = player.field.filter((m) => m.health <= 0);
    for (const minion of dead) {
      state.effects.execute(minion.cardId, 'deathrattle', state, minion, {});
      player.graveyard.push(minion);
    }
    player.field = player.field.filter((m) => m.health > 0);
  }
  return state;
}

// PARAM: 死亡/胜负结算时机由 flags.deathTiming 决定
function maybeSettleDeaths(state) {
  if (state.rules.flags.deathTiming === 'after-every-command') {
    state = processDeaths(state);
    const w = checkWinner(state);
    if (w !== null) state.winner = w;
  }
  return state;
}

function createPlayerState(hand, deck, baseHealth, startPower, hasPowerToken, rules) {
  const p = {
    baseHealth,
    maxBaseHealth: baseHealth,
    armor: 0,
    power: startPower,
    maxPower: startPower,
    fatigue: 0,
    hand,
    deck,
    graveyard: [],
    field: [],
    building: null,
    mulliganDone: false,
    hasPowerToken,
  };
  if (rules.hooks.onCreatePlayer) rules.hooks.onCreatePlayer(p, rules);
  return p;
}

// PARAM: createGame(pack, config)：读 pack.rules.flags 建初始 state；rules/effects/getCardById 随 state 走
function createGame(pack, config) {
  const rules = pack.rules;
  const flags = rules.flags;
  const rng = new SeededRNG(config.seed);

  const p1Deck = rng.shuffle([...config.player1.deck]);
  const p2Deck = rng.shuffle([...config.player2.deck]);

  const opts = config.options || {};
  const startHand = opts.startHandSize || flags.startHand || 3;
  const baseHealth = opts.baseHealth || flags.baseHealth || 20;
  const startPower =
    opts.startPower != null ? opts.startPower : flags.startPower != null ? flags.startPower : 0;

  const p1Hand = p1Deck.splice(0, startHand);
  const p2Hand = p2Deck.splice(0, startHand + 1);

  return {
    rng,
    rules,
    effects: pack.registry,
    getCardById: pack.getCardById,
    turn: 1,
    phase: 'MULLIGAN',
    currentPlayer: 0,
    winner: null,
    maxTurns: opts.maxTurns || flags.maxTurns || 50,
    maxPowerCap: opts.maxPower || flags.maxPower || 10,
    players: [
      createPlayerState(p1Hand, p1Deck, baseHealth, startPower, false, rules),
      createPlayerState(p2Hand, p2Deck, baseHealth, startPower, true, rules),
    ],
  };
}

function processCommand(state, command) {
  if (state.winner !== null) {
    return { ...cloneState(state), error: 'Game is over' };
  }

  const s = cloneState(state);

  let result;
  switch (command.type) {
    case 'MULLIGAN':
      result = handleMulligan(s, command);
      break;
    case 'PLAY_CARD':
      result = handlePlayCard(s, command);
      break;
    case 'ATTACK':
      result = handleAttack(s, command);
      break;
    case 'END_TURN':
      result = handleEndTurn(s, command);
      break;
    case 'CONCEDE':
      result = handleConcede(s, command);
      break;
    default:
      return { ...s, error: `Unknown command type: ${command.type}` };
  }

  // PARAM: afterCommand 逃生舱（crimsonfront 不定义 → 无操作）
  const after = result.rules && result.rules.hooks.afterCommand;
  if (after) result = after(result, command) || result;

  return result;
}

function handleMulligan(state, command) {
  if (state.phase !== 'MULLIGAN') {
    return { ...state, error: 'Not in mulligan phase' };
  }

  const player = state.players[state.currentPlayer];
  if (player.mulliganDone) {
    return { ...state, error: 'Already mulliganed' };
  }

  const indices = command.cardIndices || [];
  const swappedCards = [];
  const keptCards = [];

  for (let i = 0; i < player.hand.length; i++) {
    if (indices.includes(i)) swappedCards.push(player.hand[i]);
    else keptCards.push(player.hand[i]);
  }

  player.deck.push(...swappedCards);
  const newCards = player.deck.splice(0, swappedCards.length);
  player.hand = [...keptCards, ...newCards];
  player.mulliganDone = true;

  state.currentPlayer = 1;

  if (state.players[0].mulliganDone && state.players[1].mulliganDone) {
    state.phase = 'MAIN';
    state.currentPlayer = 0;
    // NOTE: MAIN 阶段双方 power=1 是 crimsonfront 现行为，暂硬编码（见 PROJECT_EXPERIENCES.md §14 #1）
    state.players[0].power = 1;
    state.players[0].maxPower = 1;
    state.players[1].power = 1;
    state.players[1].maxPower = 1;
  }

  return state;
}

function handlePlayCard(state, command) {
  if (state.phase !== 'MAIN') {
    return { ...state, error: 'Not in main phase' };
  }

  const player = state.players[state.currentPlayer];
  const { cardIndex, position, targetId } = command;

  if (cardIndex < 0 || cardIndex >= player.hand.length) {
    return { ...state, error: 'Invalid card index' };
  }

  const card = player.hand[cardIndex];
  const def = state.getCardById(card.cardId);
  if (!def) {
    return { ...state, error: 'Unknown card' };
  }

  const cost = getEffectiveCost(state, card, player);
  if (player.power < cost) {
    return { ...state, error: 'Insufficient power' };
  }

  if (def.type === 'minion') {
    if (player.field.length >= 6) {
      return { ...state, error: 'Field is full' };
    }
    player.power -= cost;
    player.hand.splice(cardIndex, 1);
    const minion = createMinion(state, card, state.currentPlayer);
    const pos = position != null ? position : player.field.length;
    player.field.splice(pos, 0, minion);
    state.effects.execute(minion.cardId, 'battlecry', state, minion, { targetId });
  } else if (def.type === 'spell') {
    player.power -= cost;
    player.hand.splice(cardIndex, 1);
    state.effects.execute(card.cardId, 'onPlay', state, card, { targetId });
  } else if (def.type === 'building') {
    player.power -= cost;
    player.hand.splice(cardIndex, 1);
    const building = createBuilding(state, card, state.currentPlayer);
    player.building = building;
    state.effects.execute(building.cardId, 'onBuild', state, building, { targetId });
  }

  return maybeSettleDeaths(state); // PARAM: attack-only 时无操作，等价原行为
}

function handleAttack(state, command) {
  if (state.phase !== 'MAIN') {
    return { ...state, error: 'Not in main phase' };
  }

  const { attackerId, targetId } = command;
  const currentPlayer = state.currentPlayer;
  const opponent = 1 - currentPlayer;

  const attacker = state.players[currentPlayer].field.find((m) => m.id === attackerId);
  if (!attacker) {
    return { ...state, error: 'Attacker not found' };
  }
  if (!attacker.canAttack || attacker.attacksLeft <= 0) {
    return { ...state, error: 'Minion cannot attack' };
  }
  if (attacker.frozen) {
    return { ...state, error: 'Minion is frozen' };
  }

  const targets = computeAttackTargets(state, attacker);
  if (targetId === 'base') {
    // PARAM: 攻击基地前提由 flags.attackRule + filterAttackTargets 共同决定
    if (!targets.canAttackBase) {
      return { ...state, error: 'Must clear enemy minions first' };
    }
    state.players[opponent].baseHealth -= attacker.attack;
    attacker.attacksLeft--;
    if (attacker.attacksLeft <= 0) attacker.canAttack = false;
    const stealthIdx = attacker.keywords.indexOf('stealth');
    if (stealthIdx !== -1) attacker.keywords.splice(stealthIdx, 1);
  } else {
    const target = state.players[opponent].field.find((m) => m.id === targetId);
    if (!target) {
      return { ...state, error: 'Target not found' };
    }
    if (target.keywords.includes('stealth')) {
      return { ...state, error: 'Cannot target stealth minion' };
    }
    // PARAM: 目标门禁 hook（crimsonfront 无 hook → minionTargets 含全部非潜行随从 → 恒通过）
    if (!targets.minionTargets.some((m) => m.id === target.id)) {
      return { ...state, error: 'Must attack taunt' };
    }
    // PARAM: 可选目标 hook（crimsonfront 不定义 → 放行）
    if (!canAttackTarget(state, attacker, target)) {
      return { ...state, error: 'Cannot attack this target' };
    }

    let attackerDamage = attacker.attack;
    let targetDamage = target.attack;
    if (attacker.keywords.includes('anti_mech') && target.tags.includes('mechanic')) attackerDamage *= 2;
    if (target.keywords.includes('anti_mech') && attacker.tags.includes('mechanic')) targetDamage *= 2;

    target.health -= attackerDamage;
    attacker.health -= targetDamage;

    attacker.attacksLeft--;
    if (attacker.attacksLeft <= 0) attacker.canAttack = false;

    const stealthIdx = attacker.keywords.indexOf('stealth');
    if (stealthIdx !== -1) attacker.keywords.splice(stealthIdx, 1);

    processDeaths(state);
  }

  const winner = checkWinner(state);
  if (winner !== null) state.winner = winner;

  return state;
}

function handleEndTurn(state, command) {
  if (state.phase !== 'MAIN') {
    return { ...state, error: 'Not in main phase' };
  }

  const currentPlayer = state.currentPlayer;
  const opponent = 1 - currentPlayer;

  for (const minion of state.players[currentPlayer].field) {
    state.effects.execute(minion.cardId, 'onTurnEnd', state, minion, {});
  }

  state.currentPlayer = opponent;
  const newPlayer = state.players[opponent];

  const powerCap = state.maxPowerCap || 10;
  newPlayer.maxPower = Math.min(powerCap, newPlayer.maxPower + 1);
  newPlayer.power = newPlayer.maxPower;

  if (newPlayer.deck.length > 0) {
    newPlayer.hand.push(newPlayer.deck.shift());
  } else {
    newPlayer.fatigue++;
    newPlayer.baseHealth -= newPlayer.fatigue;
  }

  for (const minion of newPlayer.field) {
    if (minion.frozen) {
      minion.frozen = false;
      minion.canAttack = false;
      minion.attacksLeft = 0;
    } else {
      minion.canAttack = true;
      minion.attacksLeft = minion.keywords.includes('windfury') ? 2 : 1;
    }
  }

  for (const minion of newPlayer.field) {
    state.effects.execute(minion.cardId, 'onTurnStart', state, minion, {});
  }

  state.turn++;

  state = maybeSettleDeaths(state); // PARAM: attack-only 时无操作，等价原行为

  const winner = checkWinner(state);
  if (winner !== null) state.winner = winner;

  return state;
}

function handleConcede(state, command) {
  state.winner = 1 - command.player;
  return state;
}

function checkWinner(state) {
  if (state.winner !== null) return state.winner;
  const p0Dead = state.players[0].baseHealth <= 0;
  const p1Dead = state.players[1].baseHealth <= 0;

  if (p0Dead && p1Dead) return 'draw';
  if (p0Dead) return 1;
  if (p1Dead) return 0;
  if (state.turn > (state.maxTurns || 50)) return 'draw';
  return null;
}

function getLegalCommands(state) {
  if (state.winner !== null) return [];

  if (state.phase === 'MULLIGAN') {
    const player = state.players[state.currentPlayer];
    if (player.mulliganDone) return [];
    const commands = [{ type: 'MULLIGAN', cardIndices: [] }];
    for (let i = 0; i < player.hand.length; i++) {
      commands.push({ type: 'MULLIGAN', cardIndices: [i] });
    }
    return commands;
  }

  if (state.phase === 'MAIN') {
    const commands = [];
    const player = state.players[state.currentPlayer];

    for (let i = 0; i < player.hand.length; i++) {
      const card = player.hand[i];
      const def = state.getCardById(card.cardId);
      if (!def) continue;
      const cost = getEffectiveCost(state, card, player);
      if (cost > player.power) continue;
      if (def.type === 'minion' && player.field.length >= 6) continue;
      commands.push({ type: 'PLAY_CARD', cardIndex: i, position: player.field.length, targetId: null });
    }

    for (const minion of player.field) {
      if (!minion.canAttack || minion.attacksLeft <= 0 || minion.frozen) continue;
      // PARAM: 目标枚举由 computeAttackTargets 统一决策（attackRule flag + filterAttackTargets hook）
      const { minionTargets, canAttackBase: baseOK } = computeAttackTargets(state, minion);
      if (baseOK) {
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
      }
      for (const enemy of minionTargets) {
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: enemy.id });
      }
    }

    commands.push({ type: 'END_TURN' });
    return commands;
  }

  return [];
}

function runAITurn(state, difficulty) {
  const { getAICommands } = require('./aiController');
  let maxSteps = 50;
  while (state.winner === null && maxSteps-- > 0) {
    const commands = getAICommands(state, difficulty);
    if (!commands || commands.length === 0) break;
    for (const cmd of commands) {
      state = processCommand(state, cmd);
      if (state.winner !== null) break;
    }
    if (commands.some(c => c.type === 'END_TURN')) break;
  }
  return state;
}

module.exports = { createGame, processCommand, checkWinner, getLegalCommands, runAITurn, cloneState };

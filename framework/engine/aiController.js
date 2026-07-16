const { processCommand, cloneState } = require('./gameEngine');

function evaluateBoard(state, playerIndex) {
  const me = state.players[playerIndex];
  const opp = state.players[1 - playerIndex];
  let score = 0;

  // Friendly minions
  for (const m of me.field) {
    score += m.attack * 2 + m.health;
    if (m.keywords.includes('stealth')) score += 2;
    if (m.keywords.includes('windfury')) score += m.attack;
  }

  // Enemy minions (subtract)
  for (const m of opp.field) {
    score -= m.attack * 2 + m.health;
    if (m.keywords.includes('stealth')) score -= 2;
    if (m.keywords.includes('windfury')) score -= m.attack;
  }

  // Base health advantage
  score += (me.baseHealth - opp.baseHealth) * 0.5;

  // Hand advantage
  score += (me.hand.length - opp.hand.length) * 2;

  // Building bonus
  if (me.building) score += 5;
  if (opp.building) score -= 5;

  return score;
}

function calculateLethal(state, playerIndex) {
  const me = state.players[playerIndex];
  const opp = state.players[1 - playerIndex];

  // Must clear the enemy board before hitting the commander
  if (opp.field.length > 0) {
    return { canLethal: false, sequence: [] };
  }

  // Collect all attackable minions and their damage
  const attackers = me.field.filter(m => m.canAttack && m.attacksLeft > 0 && !m.frozen);
  let totalDamage = 0;
  const sequence = [];

  for (const m of attackers) {
    const dmg = m.attack * m.attacksLeft;
    totalDamage += dmg;
    for (let i = 0; i < m.attacksLeft; i++) {
      sequence.push({ type: 'ATTACK', attackerId: m.id, targetId: 'base' });
    }
  }

  if (totalDamage >= opp.baseHealth) {
    return { canLethal: true, sequence };
  }

  return { canLethal: false, sequence: [] };
}

function getEffectiveCost(state, card, player) {
  const def = state.getCardById(card.cardId);
  const base = def.cost;
  const hook = state.rules.hooks.getEffectiveCost;
  const hooked = hook ? hook(state, player, def, base) : undefined;
  return hooked != null ? hooked : base;
}

function cardValue(state, card, player) {
  const def = state.getCardById(card.cardId);
  let value = (def.attack || 0) * 2 + (def.health || 0) - def.cost;
  if (def.keywords) {
    for (const kw of def.keywords) {
      if (kw === 'stealth') value += 2;
      else if (kw === 'windfury') value += (def.attack || 0);
      else if (kw === 'charge') value += 2;
      else if (kw === 'battlecry') value += 1;
      else if (kw === 'deathrattle') value += 1;
    }
  }
  return value;
}

function evaluateThreat(minion) {
  let threat = minion.attack * 2 + minion.health;
  if (minion.keywords.includes('stealth')) threat += 3;
  if (minion.keywords.includes('windfury')) threat += minion.attack;
  if (minion.keywords.includes('charge')) threat += 2;
  return threat;
}

function isBuffSpell(def) {
  if (def.type !== 'spell') return false;
  if (def.keywords && def.keywords.includes('buff')) return true;
  if (def.effect && typeof def.effect === 'string') {
    return def.effect.includes('buff') || def.effect.includes('增益') || 
           def.effect.includes('强化') || def.effect.includes('+');
  }
  return false;
}

function easyAI(state) {
  const commands = [];
  const player = state.players[state.currentPlayer];
  const opponent = state.players[1 - state.currentPlayer];

  // Play cards: highest cost first
  const playableCards = [];
  for (let i = 0; i < player.hand.length; i++) {
    const card = player.hand[i];
    const def = state.getCardById(card.cardId);
    if (!def) continue;
    const cost = getEffectiveCost(state, card, player);
    if (cost > player.power) continue;
    if (def.type === 'minion' && player.field.length >= 6) continue;
    playableCards.push({ cardIndex: i, cost, def });
  }
  playableCards.sort((a, b) => a.cost - b.cost);

  const spells = playableCards.filter(p => p.def.type === 'spell');
  const minions = playableCards.filter(p => p.def.type !== 'spell');

  const highThreatEnemy = opponent.field.filter(m => !m.keywords.includes('stealth'))
    .sort((a, b) => evaluateThreat(b) - evaluateThreat(a))[0];

  if (highThreatEnemy && spells.length > 0) {
    playableCards.sort((a, b) => {
      if (a.def.type === 'spell' && b.def.type !== 'spell') return -1;
      if (a.def.type !== 'spell' && b.def.type === 'spell') return 1;
      return a.cost - b.cost;
    });
  }

  for (const { cardIndex } of playableCards) {
    commands.push({ type: 'PLAY_CARD', cardIndex, position: player.field.length, targetId: null });
  }

  // Attack: balance between trading and face damage
  const attackableMinions = player.field.filter(m => m.canAttack && m.attacksLeft > 0 && !m.frozen);
  for (const minion of attackableMinions) {
    const targetables = opponent.field.filter(m => !m.keywords.includes('stealth'));
    if (opponent.field.length > 0 && targetables.length > 0) {
      const shouldHitFace = Math.random() > 0.3;
      if (shouldHitFace || opponent.baseHealth <= minion.attack * 2) {
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
      } else {
        const target = targetables[Math.floor(Math.random() * targetables.length)];
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: target.id });
      }
    } else {
      commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
    }
  }

  commands.push({ type: 'END_TURN' });
  return commands;
}

function mediumAI(state) {
  const commands = [];
  const player = state.players[state.currentPlayer];
  const opponent = state.players[1 - state.currentPlayer];

  // Play cards: sorted by value
  const playableCards = [];
  for (let i = 0; i < player.hand.length; i++) {
    const card = player.hand[i];
    const def = state.getCardById(card.cardId);
    if (!def) continue;
    const cost = getEffectiveCost(state, card, player);
    if (cost > player.power) continue;
    if (def.type === 'minion' && player.field.length >= 6) continue;
    playableCards.push({ cardIndex: i, value: cardValue(state, card, player), cost, def });
  }
  playableCards.sort((a, b) => {
    if (a.cost !== b.cost) return a.cost - b.cost;
    return b.value - a.value;
  });

  const highThreatEnemy = opponent.field.filter(m => !m.keywords.includes('stealth'))
    .sort((a, b) => evaluateThreat(b) - evaluateThreat(a))[0];

  if (highThreatEnemy && playableCards.some(p => p.def.type === 'spell')) {
    playableCards.sort((a, b) => {
      if (a.def.type === 'spell' && b.def.type !== 'spell') return -1;
      if (a.def.type !== 'spell' && b.def.type === 'spell') return 1;
      if (a.cost !== b.cost) return a.cost - b.cost;
      return b.value - a.value;
    });
  }

  const hasBuffSpell = playableCards.some(p => isBuffSpell(p.def));
  const hasHighAttackMinion = playableCards.some(p => 
    p.def.type === 'minion' && (p.def.attack || 0) >= 4
  );

  if (hasBuffSpell && hasHighAttackMinion && player.field.length > 0) {
    playableCards.sort((a, b) => {
      const aIsBuff = isBuffSpell(a.def);
      const bIsBuff = isBuffSpell(b.def);
      if (aIsBuff && !bIsBuff) return -1;
      if (!aIsBuff && bIsBuff) return 1;
      if (a.cost !== b.cost) return a.cost - b.cost;
      return b.value - a.value;
    });
  }

  for (const { cardIndex } of playableCards) {
    commands.push({ type: 'PLAY_CARD', cardIndex, position: player.field.length, targetId: null });
  }

  // Attack: balance between trading and face damage; evaluate trade efficiency
  const attackableMinions = player.field.filter(m => m.canAttack && m.attacksLeft > 0 && !m.frozen);
  for (const minion of attackableMinions) {
    const targetables = opponent.field.filter(m => !m.keywords.includes('stealth'));
    if (opponent.field.length > 0 && targetables.length > 0) {
      const shouldHitFace = Math.random() > 0.2;
      if (shouldHitFace || opponent.baseHealth <= minion.attack) {
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
      } else {
        let bestTarget = targetables[0];
        let bestTradeValue = -Infinity;
        for (const enemy of targetables) {
          const canKill = enemy.health <= minion.attack;
          const willSurvive = minion.health > enemy.attack;
          let tradeValue;
          if (canKill && willSurvive) {
            tradeValue = enemy.attack * 2 + enemy.health;
          } else if (canKill && !willSurvive) {
            tradeValue = (enemy.attack * 2 + enemy.health) - (minion.attack * 2 + minion.health);
          } else {
            tradeValue = -(enemy.attack * 2 + enemy.health);
          }
          if (tradeValue > bestTradeValue) {
            bestTradeValue = tradeValue;
            bestTarget = enemy;
          }
        }
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: bestTarget.id });
      }
    } else {
      commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
    }
  }

  commands.push({ type: 'END_TURN' });
  return commands;
}

function hardAI(state) {
  const playerIndex = state.currentPlayer;

  // Check for lethal first
  const lethal = calculateLethal(state, playerIndex);
  if (lethal.canLethal) {
    return [...lethal.sequence, { type: 'END_TURN' }];
  }

  // Fall back to medium strategy
  return mediumAI(state);
}

function expertAI(state) {
  const playerIndex = state.currentPlayer;

  const lethal = calculateLethal(state, playerIndex);
  if (lethal.canLethal) {
    return [...lethal.sequence, { type: 'END_TURN' }];
  }

  const bestSequence = findBestSequence(state, playerIndex, 2);
  return bestSequence.length > 0 ? bestSequence : hardAI(state);
}

function findBestSequence(state, playerIndex, depth) {
  if (depth <= 0) {
    return mediumAI(state);
  }

  const player = state.players[playerIndex];
  const playableCards = [];
  for (let i = 0; i < player.hand.length; i++) {
    const card = player.hand[i];
    const def = state.getCardById(card.cardId);
    if (!def) continue;
    const cost = getEffectiveCost(state, card, player);
    if (cost > player.power) continue;
    if (def.type === 'minion' && player.field.length >= 6) continue;
    playableCards.push({ cardIndex: i, cost, def });
  }

  if (playableCards.length === 0) {
    const commands = [];
    const attackableMinions = player.field.filter(m => m.canAttack && m.attacksLeft > 0 && !m.frozen);
    const opponent = state.players[1 - playerIndex];
    for (const minion of attackableMinions) {
      const targetables = opponent.field.filter(m => !m.keywords.includes('stealth'));
      if (opponent.field.length > 0 && targetables.length > 0) {
        const shouldHitFace = Math.random() > 0.1;
        if (shouldHitFace || opponent.baseHealth <= minion.attack) {
          commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
        } else {
          let bestTarget = targetables[0];
          let bestTradeValue = -Infinity;
          for (const enemy of targetables) {
            const canKill = enemy.health <= minion.attack;
            const willSurvive = minion.health > enemy.attack;
            let tradeValue;
            if (canKill && willSurvive) {
              tradeValue = enemy.attack * 2 + enemy.health;
            } else if (canKill && !willSurvive) {
              tradeValue = (enemy.attack * 2 + enemy.health) - (minion.attack * 2 + minion.health);
            } else {
              tradeValue = -(enemy.attack * 2 + enemy.health);
            }
            if (tradeValue > bestTradeValue) {
              bestTradeValue = tradeValue;
              bestTarget = enemy;
            }
          }
          commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: bestTarget.id });
        }
      } else {
        commands.push({ type: 'ATTACK', attackerId: minion.id, targetId: 'base' });
      }
    }
    commands.push({ type: 'END_TURN' });
    return commands;
  }

  let bestScore = -Infinity;
  let bestCommands = [];

  for (const { cardIndex, def } of playableCards) {
    let newState = processCommand(cloneState(state), {
      type: 'PLAY_CARD',
      cardIndex,
      position: state.players[playerIndex].field.length,
      targetId: null
    });

    const remainingPower = newState.players[playerIndex].power;
    const remainingPlayables = playableCards.filter((_, i) => i !== cardIndex);
    
    let simulatedCommands = [];
    if (remainingPlayables.length > 0 && remainingPower > 0) {
      simulatedCommands = findBestSequence(newState, playerIndex, depth - 1);
    } else {
      simulatedCommands = findBestSequence(newState, playerIndex, 0);
    }

    for (const cmd of simulatedCommands) {
      if (cmd.type === 'PLAY_CARD') {
        newState = processCommand(cloneState(newState), cmd);
      } else if (cmd.type === 'ATTACK') {
        newState = processCommand(cloneState(newState), cmd);
      }
    }

    const score = evaluateBoard(newState, playerIndex);

    if (score > bestScore) {
      bestScore = score;
      const playCmd = { type: 'PLAY_CARD', cardIndex, position: state.players[playerIndex].field.length, targetId: null };
      bestCommands = [playCmd, ...simulatedCommands.filter(c => c.type !== 'END_TURN')];
    }
  }

  if (bestCommands.length > 0) {
    bestCommands.push({ type: 'END_TURN' });
  }

  return bestCommands;
}

function getAICommands(state, difficulty) {
  // MULLIGAN phase
  if (state.phase === 'MULLIGAN') {
    return [{ type: 'MULLIGAN', cardIndices: [] }];
  }

  switch (difficulty) {
    case 'easy':
      return easyAI(state);
    case 'medium':
      return mediumAI(state);
    case 'hard':
      return hardAI(state);
    case 'expert':
      return expertAI(state);
    default:
      return easyAI(state);
  }
}

module.exports = { getAICommands, evaluateBoard, calculateLethal };

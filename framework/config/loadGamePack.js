const path = require('path');
const { validate } = require('./schema');
const { EffectRegistry } = require('../engine/effects');

const LIVE_TRIGGERS = ['battlecry', 'onPlay', 'onBuild', 'deathrattle', 'onTurnStart', 'onTurnEnd'];
const DEAD_TRIGGERS = ['onAttack', 'aura', 'heroPower'];

function warnDeadTriggers(registry) {
  for (const cardId of registry.allCardIds()) {
    for (const trigger of registry.getTriggers(cardId)) {
      if (DEAD_TRIGGERS.includes(trigger)) {
        console.warn(
          `[loadGamePack] card "${cardId}" registers dead trigger "${trigger}" — engine does not dispatch it (live triggers: ${LIVE_TRIGGERS.join(', ')}).`
        );
      }
    }
  }
}

function loadGamePack(gameId) {
  const pack = require(path.join(__dirname, '..', '..', 'card-games', gameId, 'config'));
  validate(pack);

  const registry = new EffectRegistry();
  pack.registerEffects(registry);
  warnDeadTriggers(registry);

  return {
    ...pack,
    registry,
    getCardById: pack.cards.getCardById,
  };
}

module.exports = { loadGamePack, warnDeadTriggers, LIVE_TRIGGERS, DEAD_TRIGGERS };

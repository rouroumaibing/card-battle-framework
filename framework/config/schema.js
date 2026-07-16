const VALID_TYPES = ['minion', 'spell', 'building'];
const REQUIRED_CARD_FIELDS = ['id', 'name', 'faction', 'type', 'cost'];

const FLAG_TYPES = {
  baseHealth: 'number',
  maxPower: 'number',
  maxTurns: 'number',
  startHand: 'number',
  startPower: 'number',
  attackRule: 'string',
  deathTiming: 'string',
  hasRarity: 'boolean',
};
const VALID_FLAG_NAMES = Object.keys(FLAG_TYPES);
const FLAG_ENUMS = {
  attackRule: ['clear-board', 'taunt'],
  deathTiming: ['attack-only', 'after-every-command'],
};

const VALID_HOOK_NAMES = [
  'getEffectiveCost',
  'filterAttackTargets',
  'canAttackTarget',
  'onCreatePlayer',
  'afterCommand',
];

function validate(pack) {
  if (!pack || typeof pack !== 'object') throw new Error('game-pack must be an object');
  if (!pack.meta || !pack.meta.id) throw new Error('game-pack.meta.id is required');
  if (!pack.cards || !Array.isArray(pack.cards.allCards)) {
    throw new Error('game-pack.cards.allCards must be an array');
  }

  for (const card of pack.cards.allCards) {
    for (const f of REQUIRED_CARD_FIELDS) {
      if (card[f] === undefined || card[f] === null) {
        throw new Error(`card ${card.id || '?'} missing field: ${f}`);
      }
    }
    if (!VALID_TYPES.includes(card.type)) {
      throw new Error(`card ${card.id} invalid type: ${card.type}`);
    }
    if (card.type === 'minion' && typeof card.attack !== 'number') {
      throw new Error(`minion ${card.id} needs numeric attack`);
    }
    if ((card.type === 'minion' || card.type === 'building') && typeof card.health !== 'number') {
      throw new Error(`${card.type} ${card.id} needs numeric health`);
    }
  }

  if (!pack.rules || typeof pack.rules !== 'object') throw new Error('game-pack.rules required');
  const flags = pack.rules.flags || {};
  for (const name of Object.keys(flags)) {
    if (!VALID_FLAG_NAMES.includes(name)) throw new Error(`unknown rule flag: ${name}`);
    if (typeof flags[name] !== FLAG_TYPES[name]) {
      throw new Error(`flag ${name} must be ${FLAG_TYPES[name]}`);
    }
    if (FLAG_ENUMS[name] && !FLAG_ENUMS[name].includes(flags[name])) {
      throw new Error(`flag ${name} invalid value: ${flags[name]}`);
    }
  }

  const hooks = pack.rules.hooks || {};
  for (const name of Object.keys(hooks)) {
    if (!VALID_HOOK_NAMES.includes(name)) throw new Error(`unknown rule hook: ${name}`);
    if (typeof hooks[name] !== 'function') throw new Error(`hook ${name} must be a function`);
  }

  if (typeof pack.registerEffects !== 'function') {
    throw new Error('game-pack.registerEffects must be a function');
  }
  return true;
}

module.exports = { validate, VALID_TYPES, VALID_FLAG_NAMES, VALID_HOOK_NAMES, FLAG_ENUMS };

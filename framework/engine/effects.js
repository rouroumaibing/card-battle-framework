class EffectRegistry {
  constructor() {
    this._map = new Map(); // cardId -> { trigger: fn }
  }

  register(cardId, effects) {
    this._map.set(cardId, effects);
  }

  has(cardId, trigger) {
    const e = this._map.get(cardId);
    return !!(e && typeof e[trigger] === 'function');
  }

  getTriggers(cardId) {
    const e = this._map.get(cardId);
    if (!e) return [];
    return Object.keys(e).filter((k) => typeof e[k] === 'function');
  }

  execute(cardId, trigger, state, self, context) {
    const e = this._map.get(cardId);
    if (!e) return state;
    const fn = e[trigger];
    if (typeof fn !== 'function') return state;
    return fn(state, self, context);
  }

  allCardIds() {
    return [...this._map.keys()];
  }
}

module.exports = { EffectRegistry };

// framework/ui/shell/engineBridge.mjs — 游戏无关引擎门面
import { createGame, processCommand, checkWinner, getLegalCommands, runAITurn } from '../../engine/dist/gameEngine.mjs';
import { getAICommands } from '../../engine/dist/aiController.mjs';
import { EffectRegistry } from '../../engine/dist/effects.mjs';

export class EngineBridge {
  // runtimePack = { meta, cards, rules, registerEffects }；settingsStore 提供 loadSettings()
  constructor(runtimePack, settingsStore) {
    this._pack = runtimePack;
    this._settingsStore = settingsStore;
    this._registry = new EffectRegistry();
    runtimePack.registerEffects(this._registry);
    this.state = null;
  }

  _buildPack() {
    return {
      rules: this._pack.rules,
      registry: this._registry,
      getCardById: this._pack.cards.getCardById,
    };
  }

  startGame(config) {
    const s = this._settingsStore.loadSettings();
    const options = {
      baseHealth: s.baseHealth, startPower: s.startPower, maxPower: s.maxPower,
      maxTurns: s.maxTurns, startHandSize: s.startHandSize,
      ...(config.options || {}),
    };
    this.state = createGame(this._buildPack(), { ...config, options });
    this.state = processCommand(this.state, { type: 'MULLIGAN', cardIndices: [] });
    this.state = processCommand(this.state, { type: 'MULLIGAN', cardIndices: [] });
    return this.state;
  }

  playCard(cardIndex, position, targetId) {
    this.state = processCommand(this.state, { type: 'PLAY_CARD', cardIndex, position, targetId });
    return this.state;
  }
  attack(attackerId, targetId) {
    this.state = processCommand(this.state, { type: 'ATTACK', attackerId, targetId });
    return this.state;
  }
  endTurn() { this.state = processCommand(this.state, { type: 'END_TURN' }); return this.state; }
  concede() { this.state = processCommand(this.state, { type: 'CONCEDE', player: 0 }); return this.state; }
  runAITurn(difficulty) { this.state = runAITurn(this.state, difficulty); return this.state; }
  getAICommands(difficulty) { return getAICommands(this.state, difficulty); }
  getState() { return this.state; }
  getLegalCommands() { return getLegalCommands(this.state); }
  checkWinner() { return checkWinner(this.state); }
}

// framework/network/networkBridge.mjs
import { mirrorState, mirrorWinner, rehydrateRng } from './stateMirror.mjs';

export class NetworkBridge {
  constructor(initialState, myIndex, net, options = {}) {
    this.myIndex = myIndex;
    this.net = net;
    this.chatStore = options.chatStore || null;
    this.cardIndex = options.cardIndex || null;
    // PARAM: statePack 重挂引擎依赖（rules/effects/getCardById）——JSON 序列化会剥离这些函数引用，
    //        客户端乐观预演的 processCommand/getLegalCommands 依赖它们
    this._statePack = options.statePack || null;
    this.mirror = this._rehydrate(initialState);
    this._prevMirror = null;
    this._lastCmd = null;
    this.onAuthoritativeState = null;
    this.onGameEnd = null;
    this.onOpponentLeft = null;
    this.onOpponentDisconnected = null;
    this.onOpponentReconnected = null;
  }

  handleServerMessage(msg) {
    switch (msg.type) {
      case 'state':
        this.applyAuthoritative(msg.state);
        break;
      case 'game_end':
        if (typeof this.onGameEnd === 'function') {
          this.onGameEnd(mirrorWinner(msg.winner, this.myIndex));
        }
        break;
      case 'opponent_left':
        if (typeof this.onOpponentLeft === 'function') this.onOpponentLeft();
        break;
      case 'opponent_disconnected':
        if (typeof this.onOpponentDisconnected === 'function') this.onOpponentDisconnected();
        break;
      case 'opponent_reconnected':
        if (typeof this.onOpponentReconnected === 'function') this.onOpponentReconnected();
        break;
      default:
        break;
    }
  }

  // PARAM: rehydrateRng 重建 RNG，再挂回引擎依赖 pack（否则 processCommand/getLegalCommands 抛错）
  _rehydrate(plainState) {
    const s = rehydrateRng(plainState);
    if (s && this._statePack) {
      s.rules = this._statePack.rules;
      s.effects = this._statePack.effects;
      s.getCardById = this._statePack.getCardById;
    }
    return s;
  }

  applyAuthoritative(plainState) {
    const newState = this._rehydrate(plainState);
    if (this.chatStore && this._prevMirror) {
      const actions = this._diffActions(this._prevMirror, newState, this._lastCmd);
      for (const text of actions) {
        this.chatStore.add({ from: 'system', text, scope: 'battle', ts: Date.now() });
      }
    }
    this.mirror = newState;
    this._prevMirror = null;
    this._lastCmd = null;
    if (typeof this.onAuthoritativeState === 'function') this.onAuthoritativeState();
  }

  _isMyTurn() {
    return !!this.mirror && this.mirror.currentPlayer === this.myIndex;
  }

  _localAndSend(cmd) {
    if (!this._isMyTurn()) return this.getState();
    this._prevMirror = this.mirror;
    this._lastCmd = cmd;
    if (this._processCommand) {
      this.mirror = this._processCommand(this.mirror, cmd);
    }
    this.net.sendCommand(cmd);
    return this.getState();
  }

  setEngineFns({ processCommand, getLegalCommands, checkWinner }) {
    this._processCommand = processCommand;
    this._getLegalCommands = getLegalCommands;
    this._checkWinner = checkWinner;
  }

  startGame(config) { }
  playCard(cardIndex, position, targetId) {
    return this._localAndSend({ type: 'PLAY_CARD', cardIndex, position, targetId });
  }
  attack(attackerId, targetId) {
    return this._localAndSend({ type: 'ATTACK', attackerId, targetId });
  }
  concede() { this.net.sendConcede(); return this.getState(); }
  endTurn() { return this._localAndSend({ type: 'END_TURN' }); }
  runAITurn() { return this.getState(); }
  getAICommands() { return []; }
  getState() { return mirrorState(this.mirror, this.myIndex); }
  getLegalCommands() {
    return this._getLegalCommands ? this._getLegalCommands(this.mirror) : [];
  }
  checkWinner() {
    return this._checkWinner ? mirrorWinner(this._checkWinner(this.mirror), this.myIndex) : null;
  }

  _diffActions(prev, next, lastCmd) {
    const actions = [];
    if (!prev || !next || !lastCmd) return actions;
    const myLabel = '我方';
    const oppLabel = '对方';
    if (lastCmd.type === 'PLAY_CARD') {
      const prevPlayer = prev.players[this.myIndex];
      const isMyPlay = prev.currentPlayer === this.myIndex;
      const label = isMyPlay ? myLabel : oppLabel;
      const handEntry = prevPlayer.hand[lastCmd.cardIndex];
      if (handEntry) {
        const cardName = this._cardName(handEntry.cardId);
        const cardDef = this.cardIndex ? this.cardIndex.get(handEntry.cardId) : null;
        if (cardDef && cardDef.type === 'spell') {
          const effectDesc = cardDef.description || cardDef.text || '';
          actions.push(`${label}使用了「${cardName}」${effectDesc ? ' — ' + effectDesc : ''}`);
        } else {
          actions.push(`${label}召唤了「${cardName}」`);
        }
      }
    }
    if (lastCmd.type === 'ATTACK') {
      const isMyAttack = prev.currentPlayer === this.myIndex;
      const label = isMyAttack ? myLabel : oppLabel;
      const attackerName = this._minionName(prev, lastCmd.attackerId, isMyAttack ? 0 : 1);
      const targetLabel = lastCmd.targetId === 'base' ? '基地' : this._minionName(prev, lastCmd.targetId, isMyAttack ? 1 : 0);
      actions.push(`${label}「${attackerName}」攻击了${targetLabel}`);
    }
    return actions;
  }

  _cardName(cardId) {
    if (this.cardIndex) {
      const def = this.cardIndex.get(cardId);
      if (def && def.name) return def.name;
    }
    return cardId;
  }

  _minionName(state, minionId, side) {
    const minion = state.players[side].field.find(m => m.id === minionId);
    if (minion) return this._cardName(minion.cardId);
    return minionId;
  }
}

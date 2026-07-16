// framework/ui/shell/screens/battleScreen.mjs — 游戏无关战斗屏（PVE）。
// 渲染策略：整屏 render() 重绘 .battle-content + 事件委托；粒子层 .particle-layer 建一次不随重绘销毁。
// FX 走注入的 createBattleFx 工厂（v2 契约：presenter 自持 windup→applyFn→computeFacts→放粒子→render 序列）。
// 不 import 配置层、无 hex、无游戏专属字符串；文案/插画/配色全走 theme 与 CSS 变量注入。
import { CardRenderer } from '../cardRenderer.mjs';
import { ParticleEngine } from '../fx/particleEngine.mjs';
import { SoundFX } from '../fx/soundFX.mjs';
import { computeResolutionFacts } from '../fx/resolutionFacts.mjs';
import { createDefaultFxPresenter } from '../fx/defaultFxPresenter.mjs';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export class BattleScreen {
  // 构造注入：bridge(引擎门面) / cards(卡定义数组) / theme / createBattleFx(工厂) / recordStore / settingsStore。
  constructor(app, bridge, cards, theme, createBattleFx, recordStore, settingsStore) {
    this.app = app;
    this.bridge = bridge;
    this._pveBridge = bridge; // 保留 PVE 引擎门面，online 会临时切到 netBridge，复用实例时需还原
    this.cards = cards || [];
    this.theme = theme || {};
    this.createBattleFx = createBattleFx || createDefaultFxPresenter;
    this.recordStore = recordStore;
    this.settingsStore = settingsStore;
    this.cardIndex = new Map(this.cards.map((c) => [c.id, c]));
    const cardCfg = (this.theme.battle && this.theme.battle.card) || {};
    this.renderer = new CardRenderer({ artBasePath: cardCfg.artBasePath, artEnabled: cardCfg.artEnabled });
    this.container = null;
    this.root = null;
    this.fsm = 'IDLE';
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    this._timerRAF = null;
  }

  // ---------- 生命周期 ----------
  mount(container, params) {
    this.container = container;
    this.reducedMotion = !!(typeof window !== 'undefined' && window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.settings = this.settingsStore ? this.settingsStore.loadSettings() : {};

    // online 模式：服务器已创建对局，用注入的 netBridge 替代 engineBridge（引擎函数由 app.js 注入到 netBridge）
    this.isOnline = !!(params && params.mode === 'online');
    this.netBridge = (params && params.netBridge) || null;
    this.net = (params && params.net) || null;
    this.chatStore = (params && params.chatStore) || null;
    this._chatCollapsed = false;
    this._chatReadCount = 0;

    if (this.isOnline && this.netBridge) {
      this.bridge = this.netBridge;
      this.difficulty = 'online';
      this.playerDeck = (params && params.playerDeck) || { name: '', cardIds: [] };
      this.opponentDeck = (params && params.opponentDeck) || { name: '', cardIds: [] };
      this.netBridge.onAuthoritativeState = () => this._onAuthoritativeState();
      this.netBridge.onGameEnd = (w) => this._onOnlineGameEnd(w);
      this.netBridge.onOpponentDisconnected = () => this._showDisconnectToast();
      this.netBridge.onOpponentReconnected = () => this._hideDisconnectToast();
      this.netBridge.onOpponentLeft = () => this._onOpponentLeft();
      if (this.net) this.net.registerGameHandler(this.netBridge);
      if (this.chatStore) {
        this._chatListener = () => this._renderBattleChat();
        this._chatUnsub = this.chatStore.subscribe(this._chatListener);
      }
    } else {
      this.bridge = this._pveBridge;
      this._startGame(params);
    }

    container.innerHTML = `<div class="battle-screen" data-fsm="IDLE">
        <div class="battle-content"></div>
        <div class="particle-layer"></div>
        <div class="battle-result-modal" hidden></div>
      </div>`;
    this.root = container.querySelector('.battle-screen');
    this._content = container.querySelector('.battle-content');
    this._modal = container.querySelector('.battle-result-modal');

    this.sound = new SoundFX();
    const services = {
      particles: new ParticleEngine(container.querySelector('.particle-layer')),
      sound: this.sound,
      getState: () => this.bridge.getState(),
      getRects: (t) => this._getRects(t),
      reducedMotion: this.reducedMotion,
    };
    this.fx = this.createBattleFx(services);

    this._clickHandler = (e) => this._onClick(e);
    this.root.addEventListener('click', this._clickHandler);

    this.fsm = 'IDLE';
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    this.render();
    this._startTimer();
  }

  unmount() {
    this._clearTimer();
    if (this._toastInterval) { clearInterval(this._toastInterval); this._toastInterval = null; }
    if (this._chatUnsub) { this._chatUnsub(); this._chatUnsub = null; }
    if (this.isOnline && this.net) this.net.clearGameHandler();
    if (this.root && this._clickHandler) this.root.removeEventListener('click', this._clickHandler);
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.spellfx-layer, .spellfx-video').forEach((el) => el.remove());
    }
    if (this.container) this.container.innerHTML = '';
    this.container = null;
    this.root = null;
    this._content = null;
    this._modal = null;
    this.fx = null;
  }

  _startGame(params) {
    this.difficulty = (params && params.difficulty) || 'medium';
    this.playerDeck = (params && params.playerDeck) || { name: '', cardIds: [] };
    this.opponentDeck = (params && params.opponentDeck) || { name: '', cardIds: [] };

    const firstPlayer = (params && params.firstPlayer) || 'player';
    const p1 = firstPlayer === 'player'
      ? this._toEngineDeck(this.playerDeck.cardIds, 'p1')
      : this._toEngineDeck(this.opponentDeck.cardIds, 'p1');
    const p2 = firstPlayer === 'player'
      ? this._toEngineDeck(this.opponentDeck.cardIds, 'p2')
      : this._toEngineDeck(this.playerDeck.cardIds, 'p2');

    const seed = (Date.now() % 2147483647) || 1;
    this.bridge.startGame({ seed, player1: { deck: p1 }, player2: { deck: p2 } });

    this._playerIndex = firstPlayer === 'player' ? 0 : 1;
  }

  _toEngineDeck(cardIds, prefix) {
    return (cardIds || []).map((cid, i) => ({ id: `${prefix}_${i}`, cardId: cid }));
  }

  _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---------- 渲染 ----------
  render() {
    if (!this._content) return;
    const L = (this.theme.battle && this.theme.battle.labels) || {};
    const state = this.bridge.getState();
    if (!state) return;

    const legal = this.bridge.getLegalCommands() || [];
    this._playable = new Set(legal.filter((c) => c.type === 'PLAY_CARD').map((c) => c.cardIndex));
    this._attacks = new Map();
    for (const c of legal) {
      if (c.type !== 'ATTACK') continue;
      if (!this._attacks.has(c.attackerId)) this._attacks.set(c.attackerId, new Set());
      this._attacks.get(c.attackerId).add(c.targetId);
    }
    const isPlayerTurn = state.currentPlayer === this._playerIndex && state.phase === 'MAIN' && state.winner === null;

    this._content.innerHTML = '';
    this._content.appendChild(this._sideEl(state.players[1], 1, false));
    this._content.appendChild(this._midEl(L, isPlayerTurn, state));
    this._content.appendChild(this._sideEl(state.players[0], 0, isPlayerTurn));
    this._applyTargetHighlights();
    if (this.isOnline && this.chatStore) this._renderBattleChat();
    if (this.root) this.root.dataset.fsm = this.fsm;
  }

  _sideEl(player, side, interactive) {
    const sideStr = String(side);
    const wrap = document.createElement('div');
    wrap.className = `battle-side ${side === 0 ? 'battle-player' : 'battle-opponent'}`;

    const base = document.createElement('div');
    base.className = 'base';
    base.dataset.base = sideStr;
    base.innerHTML =
      `<span class="base-health">❤ ${this._esc(player.baseHealth)}</span>` +
      (player.armor ? `<span class="base-armor">🛡 ${this._esc(player.armor)}</span>` : '') +
      `<span class="base-power">⚡ ${this._esc(player.power)}/${this._esc(player.maxPower)}</span>`;

    const board = document.createElement('div');
    board.className = 'board';
    board.dataset.board = sideStr;
    for (const m of player.field) {
      const def = this.cardIndex.get(m.cardId) || {};
      const canAttack = interactive && this._attacks.has(m.id);
      const selected = this.selectedAttackerId === m.id;
      const el = this.renderer.renderBoardMinion(m, def, { canAttack, selected });
      el.dataset.side = sideStr;
      board.appendChild(el);
    }

    if (side === 0) {
      const hand = document.createElement('div');
      hand.className = 'hand';
      player.hand.forEach((entry, i) => {
        const def = this.cardIndex.get(entry.cardId) || { id: entry.cardId, faction: 'neutral', name: entry.cardId, type: 'minion', cost: '' };
        const playable = interactive && this._playable.has(i);
        const el = this.renderer.renderHandCard(def, { playable });
        el.dataset.handIndex = String(i);
        if (this.selectedHandIndex === i) el.classList.add('selected');
        hand.appendChild(el);
      });
      wrap.appendChild(board);
      wrap.appendChild(hand);
      wrap.appendChild(base);
    } else {
      const hc = document.createElement('div');
      hc.className = 'hand-count';
      hc.textContent = `✋ ${player.hand.length}`;
      wrap.appendChild(base);
      wrap.appendChild(hc);
      wrap.appendChild(board);
    }
    return wrap;
  }

  _midEl(L, isPlayerTurn, state) {
    const mid = document.createElement('div');
    mid.className = 'battle-mid';
    const turnText = isPlayerTurn ? (L.yourTurn || '你的回合') : (L.enemyTurn || '敌方回合');
    mid.innerHTML = `
      <div class="turn-indicator">${this._esc(turnText)} · T${this._esc(state.turn)}</div>
      <div class="turn-timer-bar"><div class="turn-timer-fill"></div></div>
      <div class="battle-controls">
        <button class="btn end-turn-btn"${isPlayerTurn ? '' : ' disabled'}>${this._esc(L.endTurn || '结束回合')}</button>
        <button class="btn concede-btn">${this._esc(L.concede || '投降')}</button>
      </div>`;
    return mid;
  }

  _applyTargetHighlights() {
    if (this.fsm === 'ATTACKER_SELECTED' && this.selectedAttackerId) {
      const targets = this._attacks.get(this.selectedAttackerId) || new Set();
      targets.forEach((tid) => {
        if (tid === 'base') {
          const b = this._content.querySelector('[data-base="1"]');
          if (b) b.classList.add('targetable');
        } else {
          const el = this._content.querySelector(`[data-minion-id="${tid}"]`);
          if (el) el.classList.add('targetable');
        }
      });
    } else if (this.fsm === 'CARD_SELECTED') {
      this._content.querySelectorAll('[data-minion-id]').forEach((el) => el.classList.add('targetable'));
    }
  }

  // ---------- 交互 FSM ----------
  _locked() {
    return this.fsm === 'RESOLVING' || this.fsm === 'AI_TURN' || this.fsm === 'GAME_OVER' || this.fsm === 'WAITING_REMOTE';
  }

  _onClick(e) {
    if (this.sound) this.sound.init();
    if (this._locked()) return;
    const state = this.bridge.getState();
    if (!state || state.currentPlayer !== this._playerIndex || state.phase !== 'MAIN' || state.winner !== null) return;

    if (e.target.closest('.end-turn-btn')) { this._endTurn(); return; }
    if (e.target.closest('.concede-btn')) { this._concede(); return; }

    const minionEl = e.target.closest('[data-minion-id]');
    const baseEl = e.target.closest('[data-base]');
    const handEl = e.target.closest('.hand-card');

    if (this.fsm === 'CARD_SELECTED') {
      if (minionEl) { this._playCard(this.selectedHandIndex, minionEl.dataset.minionId); return; }
      if (handEl) { this._selectHand(Number(handEl.dataset.handIndex)); return; }
      this._deselect(); return;
    }
    if (this.fsm === 'ATTACKER_SELECTED') {
      if (minionEl && minionEl.dataset.side === '1') { this._attack(this.selectedAttackerId, minionEl.dataset.minionId); return; }
      if (baseEl && baseEl.dataset.base === '1') { this._attack(this.selectedAttackerId, 'base'); return; }
      if (minionEl && minionEl.dataset.side === '0') { this._selectAttacker(minionEl.dataset.minionId); return; }
      if (handEl) { this._selectHand(Number(handEl.dataset.handIndex)); return; }
      this._deselect(); return;
    }
    // IDLE
    if (handEl) { this._selectHand(Number(handEl.dataset.handIndex)); return; }
    if (minionEl && minionEl.dataset.side === '0') { this._selectAttacker(minionEl.dataset.minionId); return; }
  }

  _selectHand(i) {
    if (!Number.isInteger(i) || !this._playable.has(i)) return;
    if (this.selectedHandIndex === i) { this._deselect(); return; }
    const state = this.bridge.getState();
    const entry = state.players[0].hand[i];
    if (!entry) return;
    const def = this.cardIndex.get(entry.cardId);
    const boardMinions = state.players[0].field.length + state.players[1].field.length;
    if (def && def.needsTarget && boardMinions > 0) {
      this.fsm = 'CARD_SELECTED';
      this.selectedHandIndex = i;
      this.selectedAttackerId = null;
      this.render();
    } else {
      this._playCard(i, null);
    }
  }

  _selectAttacker(id) {
    if (!this._attacks.has(id)) return;
    this.fsm = 'ATTACKER_SELECTED';
    this.selectedAttackerId = id;
    this.selectedHandIndex = null;
    this.render();
  }

  _deselect() {
    this.fsm = 'IDLE';
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    this.render();
  }

  // ---------- 命令 + 演出 ----------
  async _playCard(handIndex, targetId) {
    this.fsm = 'RESOLVING';
    this._clearTimer();
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    const state = this.bridge.getState();
    const position = state.players[0].field.length;
    await this._animatePlay(handIndex, position, targetId, 0);
    this._afterAction();
  }

  async _attack(attackerId, targetId) {
    this.fsm = 'RESOLVING';
    this._clearTimer();
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    await this._animateAttack(attackerId, targetId);
    this._afterAction();
  }

  async _animatePlay(cardIndex, position, targetId, casterIndex) {
    const state = this.bridge.getState();
    const entry = state.players[casterIndex].hand[cardIndex];
    if (!entry) return;
    const def = this.cardIndex.get(entry.cardId) || { id: entry.cardId, faction: 'neutral', name: entry.cardId, type: 'minion' };
    const sourceEl = casterIndex === 0 && this._content
      ? this._content.querySelector(`.hand-card[data-hand-index="${cardIndex}"]`)
      : null;
    const before = state;
    await this.fx.playSpell({
      cardId: entry.cardId,
      card: def,
      casterIndex,
      sourceEl,
      targetId: targetId || null,
      applyFn: () => { this.bridge.playCard(cardIndex, position, targetId || null); },
      computeFacts: () => computeResolutionFacts(before, this.bridge.getState()),
      render: () => this.render(),
    });
  }

  async _animateAttack(attackerId, targetId) {
    const state = this.bridge.getState();
    const oppSide = 1 - state.currentPlayer;
    const attackerEl = this._minionEl(attackerId);
    const targetEl = targetId === 'base' ? this._baseEl(oppSide) : this._minionEl(targetId);
    const before = state;
    await this.fx.playAttack({
      attackerEl,
      targetEl,
      applyFn: () => { this.bridge.attack(attackerId, targetId); },
      computeFacts: () => computeResolutionFacts(before, this.bridge.getState()),
      render: () => this.render(),
    });
  }

  _afterAction() {
    if (this.bridge.checkWinner() !== null) { this.render(); this._checkEnd(); return; }
    this.fsm = 'IDLE';
    this.render();
    this._startTimer();
  }

  async _endTurn() {
    if (this._locked()) return;
    this.fsm = 'RESOLVING';
    this._clearTimer();
    this.selectedHandIndex = null;
    this.selectedAttackerId = null;
    this.bridge.endTurn();
    this.render();
    if (this.bridge.checkWinner() !== null) { this._checkEnd(); return; }
    if (this.isOnline) {
      this.fsm = 'WAITING_REMOTE';
      this.render();
    } else {
      await this._runAI();
    }
  }

  async _runAI() {
    this.fsm = 'AI_TURN';
    this._clearTimer();
    this.render();
    const diff = this.difficulty;
    const baseDelay = this.settings.aiDelay || 800;
    const stepDelay = this.reducedMotion ? Math.min(baseDelay, 200) : baseDelay;
    let guard = 60;
    while (guard-- > 0) {
      if (this.bridge.checkWinner() !== null) break;
      const cmds = this.bridge.getAICommands(diff);
      if (!cmds || !cmds.length) break;
      const cmd = cmds[0];
      if (cmd.type === 'END_TURN') { this.bridge.endTurn(); break; }
      if (cmd.type === 'PLAY_CARD') {
        const ci = this.bridge.getState().currentPlayer;
        await this._animatePlay(cmd.cardIndex, cmd.position, cmd.targetId, ci);
      } else if (cmd.type === 'ATTACK') {
        await this._animateAttack(cmd.attackerId, cmd.targetId);
      } else {
        this.bridge.endTurn();
        break;
      }
      await delay(stepDelay);
      if (this.bridge.checkWinner() !== null) break;
    }
    if (this.bridge.checkWinner() !== null) { this.render(); this._checkEnd(); return; }
    this.fsm = 'IDLE';
    this.render();
    this._sfx('turn_start');
    this._startTimer();
  }

  _concede() {
    if (this._locked()) return;
    const L = (this.theme.battle && this.theme.battle.labels) || {};
    const msg = L.concedeConfirm || '确认投降？此战判负。';
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(msg)) return;
    this._clearTimer();
    this.bridge.concede();
    this.render();
    this._checkEnd();
  }

  _checkEnd() {
    const w = this.bridge.checkWinner();
    this._checkEndWithWinner(w);
  }

  // 接受已镜像后的 winner（0=我方胜 / 1=负 / 'draw' / null）；online game_end 回调直接调用此处
  _checkEndWithWinner(w) {
    if (w === null) return;
    if (this.fsm === 'GAME_OVER' && this._modal && !this._modal.hidden) return;
    this.fsm = 'GAME_OVER';
    this._clearTimer();
    this._hideDisconnectToast();
    const L = (this.theme.battle && this.theme.battle.labels) || {};
    let result, text;
    if (w === 'draw') { result = 'draw'; text = L.draw || '平局'; }
    else if (w === 0) { result = 'win'; text = L.win || '胜利'; this._sfx('victory'); }
    else { result = 'loss'; text = L.lose || '战败'; this._sfx('defeat'); }
    if (this.recordStore && this.recordStore.addRecord) {
      this.recordStore.addRecord({
        result,
        playerDeckName: this.playerDeck && this.playerDeck.name,
        difficulty: this.difficulty,
        ts: Date.now(),
      });
    }
    this._showResult(text, result);
  }

  _showResult(text, result) {
    if (!this._modal) return;
    const L = (this.theme.battle && this.theme.battle.labels) || {};
    this._modal.innerHTML = `
      <div class="result-card result-${this._esc(result)}">
        <div class="result-title">${this._esc(text)}</div>
        <div class="result-actions">
          <button class="btn result-rematch">${this._esc(L.rematch || (this.isOnline ? '返回大厅' : '再来一局'))}</button>
          <button class="btn result-home">${this._esc(L.backHome || '返回主页')}</button>
        </div>
      </div>`;
    this._modal.hidden = false;
    const rematch = this._modal.querySelector('.result-rematch');
    const home = this._modal.querySelector('.result-home');
    const rematchRoute = this.isOnline ? 'onlineLobby' : 'match';
    if (rematch) rematch.addEventListener('click', () => this.app.navigate(rematchRoute));
    if (home) home.addEventListener('click', () => this.app.navigate('home'));
  }

  // ---------- 联网 ----------
  // 权威状态到达：退出 WAITING_REMOTE，重绘并检查胜负 / 重启计时器
  _onAuthoritativeState() {
    if (this.fsm === 'GAME_OVER') return;
    if (this.fsm === 'WAITING_REMOTE') this.fsm = 'IDLE';
    if (this.fsm === 'RESOLVING') this.fsm = 'IDLE';
    this.render();
    if (this.bridge.checkWinner() !== null) { this._checkEnd(); return; }
    this._startTimer();
  }

  // 服务器 game_end：winner 已被 netBridge 镜像
  _onOnlineGameEnd(winner) {
    this._checkEndWithWinner(winner);
  }

  _showDisconnectToast() {
    if (!this.root) return;
    const cfg = (this.theme.online && this.theme.online.disconnect) || {};
    const text = cfg.toastText || '对手断线，等待重连…';
    if (this.root.querySelector('.battle-toast')) return;
    const graceMs = cfg.graceMs || 180000;
    let remaining = Math.floor(graceMs / 1000);
    const fmt = (r) => `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
    const toast = document.createElement('div');
    toast.className = 'battle-toast';
    toast.innerHTML = `<span>${this._esc(text)}</span><span class="battle-toast-countdown">${fmt(remaining)}</span>`;
    this.root.appendChild(toast);
    const cd = toast.querySelector('.battle-toast-countdown');
    this._toastInterval = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) { clearInterval(this._toastInterval); this._toastInterval = null; return; }
      if (cd) cd.textContent = fmt(remaining);
    }, 1000);
  }

  _hideDisconnectToast() {
    if (this._toastInterval) { clearInterval(this._toastInterval); this._toastInterval = null; }
    if (this.root) {
      const toast = this.root.querySelector('.battle-toast');
      if (toast) toast.remove();
    }
  }

  _onOpponentLeft() {
    this._hideDisconnectToast();
    const cfg = (this.theme.online && this.theme.online.disconnect) || {};
    const text = cfg.timeoutText || '对手已离开';
    if (this.root) {
      const toast = document.createElement('div');
      toast.className = 'battle-toast';
      toast.innerHTML = `<span>${this._esc(text)}</span>`;
      this.root.appendChild(toast);
    }
  }

  // ---------- 战斗内聊天面板（可折叠） ----------
  _renderBattleChat() {
    if (!this.root || !this.chatStore) return;
    const chatCfg = this.theme.chat || {};
    const labels = chatCfg.labels || {};
    const presets = (chatCfg.presets && chatCfg.presets.battle) || [];
    const msgs = this.chatStore.get().filter((m) => m.scope === 'battle');
    const collapsed = this._chatCollapsed;
    const unread = collapsed ? Math.max(0, msgs.length - (this._chatReadCount || 0)) : 0;
    const msgsHtml = msgs.map((m) => {
      const cls = m.from === 'system' ? 'chat-msg-system' : m.from === 'me' ? 'chat-msg-me' : 'chat-msg-opp';
      return `<div class="chat-msg ${cls}">${this._esc(m.text)}</div>`;
    }).join('');
    const presetsHtml = presets.map((p) => `<button class="btn chat-preset-btn" data-preset="${this._esc(p)}">${this._esc(p)}</button>`).join('');

    let panel = this.root.querySelector('.battle-chat-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'battle-chat-panel';
      this.root.appendChild(panel);
    }
    // 保留正在输入的内容与焦点，避免 render() 重绘时清空
    const prevInput = panel.querySelector('.battle-chat-input');
    const prevValue = prevInput ? prevInput.value : '';
    const hadFocus = prevInput && typeof document !== 'undefined' && document.activeElement === prevInput;
    panel.classList.toggle('collapsed', collapsed);
    panel.innerHTML = `
      <div class="battle-chat-toggle">${collapsed ? '◀' : '▶'}</div>
      ${unread > 0 ? `<div class="battle-chat-badge">${unread}</div>` : ''}
      <div class="chat-header">${this._esc(labels.title || '聊天')} (${msgs.length})</div>
      <div class="chat-messages">${msgsHtml}</div>
      <div class="chat-input-row">
        <input class="battle-chat-input" placeholder="${this._esc(labels.placeholder || '输入消息...')}" maxlength="${chatCfg.maxLen || 200}">
        <button class="btn btn-battle-chat-send">${this._esc(labels.send || '发送')}</button>
      </div>
      ${presetsHtml ? `<div class="chat-presets">${presetsHtml}</div>` : ''}
    `;
    const newInput = panel.querySelector('.battle-chat-input');
    if (newInput && prevValue) newInput.value = prevValue;
    if (newInput && hadFocus) newInput.focus();
    const list = panel.querySelector('.chat-messages');
    if (list) list.scrollTop = list.scrollHeight;
    this._bindBattleChatEvents(panel);
  }

  _bindBattleChatEvents(panel) {
    const toggle = panel.querySelector('.battle-chat-toggle');
    if (toggle) toggle.addEventListener('click', () => {
      this._chatCollapsed = !this._chatCollapsed;
      if (!this._chatCollapsed) {
        this._chatReadCount = this.chatStore.get().filter((m) => m.scope === 'battle').length;
      }
      this._renderBattleChat();
    });
    const send = panel.querySelector('.btn-battle-chat-send');
    if (send) send.addEventListener('click', () => this._sendBattleChat(panel));
    const input = panel.querySelector('.battle-chat-input');
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this._sendBattleChat(panel); });
    panel.querySelectorAll('.chat-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => { if (this.net) this.net.sendChat(btn.dataset.preset, 'battle'); });
    });
  }

  _sendBattleChat(panel) {
    const input = panel.querySelector('.battle-chat-input');
    const text = ((input && input.value) || '').trim();
    if (!text || !this.net) return;
    this.net.sendChat(text, 'battle');
    input.value = '';
  }

  // ---------- 计时器 ----------
  _startTimer() {
    this._clearTimer();
    const state = this.bridge.getState();
    if (!state || state.currentPlayer !== this._playerIndex || state.phase !== 'MAIN' || state.winner !== null) return;
    const total = this.settings.turnTimeout || 0;
    if (total <= 0) return;
    this._timerStart = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - this._timerStart) / 1000;
      const ratio = Math.max(0, 1 - elapsed / total);
      const fill = this._content && this._content.querySelector('.turn-timer-fill');
      if (fill) fill.style.width = `${ratio * 100}%`;
      if (ratio <= 0) { this._timerRAF = null; this._endTurn(); return; }
      this._timerRAF = requestAnimationFrame(tick);
    };
    this._timerRAF = requestAnimationFrame(tick);
  }

  _clearTimer() {
    if (this._timerRAF) {
      cancelAnimationFrame(this._timerRAF);
      this._timerRAF = null;
    }
  }

  // ---------- 工具 ----------
  _minionEl(id) {
    return this._content ? this._content.querySelector(`[data-minion-id="${id}"]`) : null;
  }
  _baseEl(side) {
    return this._content ? this._content.querySelector(`[data-base="${side}"]`) : null;
  }

  _sfx(event) {
    if (!this.fx || !this.sound || !this.fx.sfxFor) return;
    const d = this.fx.sfxFor(event);
    if (d) this.sound.play(d);
  }

  // target ∈ {minion id, 'base:N', 'field:N', 'hand'} → 相对 particle-layer 的 { x, y, w, h } 中心坐标
  _getRects(target) {
    const layer = this.root && this.root.querySelector('.particle-layer');
    if (!layer || !this._content) return null;
    const t = String(target);
    let el = null;
    if (t.startsWith('base:')) el = this._content.querySelector(`[data-base="${t.slice(5)}"]`);
    else if (t.startsWith('field:')) el = this._content.querySelector(`[data-board="${t.slice(6)}"]`);
    else if (t === 'hand') el = this._content.querySelector('.battle-player .hand');
    else el = this._content.querySelector(`[data-minion-id="${t}"]`);
    if (!el) return null;
    const cr = layer.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top, w: r.width, h: r.height };
  }
}

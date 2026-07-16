// framework/network/netManager.mjs
import { WSClient } from './wsClient.mjs';
import { createChatStore } from './chatStore.mjs';

export class NetManager {
  constructor(options = {}) {
    this.serverUrl = options.serverUrl || 'ws://localhost:8099';
    this.ns = options.ns || 'card-battle';
    this.chatStore = options.chatStore || createChatStore();
    this.client = null;
    this.connState = 'disconnected';
    this.matchState = 'idle';
    this.roomId = null;
    this.mode = 'quick';
    this.deck = null;
    this.startedAt = null;
    this.errorMsg = '';
    this.listeners = new Set();
    this.idleTimer = null;
    this.IDLE_TIMEOUT_MS = 60000;
    this.gameHandler = null;
    this.gameId = null;
    this.token = null;
    this.seat = null;
    this.reconnectTimer = null;
    this.reconnectDeadlineTimer = null;
    this.reconnectAttempt = 0;
    this.RECONNECT_KEY = `${this.ns}_reconnect`;
    this.RECONNECT_WINDOW_MS = 170000;
    this.RECONNECT_BACKOFF = [500, 1000, 2000, 4000, 8000];
    this.onGameStart = null;
    this.onReconnectGiveUp = null;
  }

  ensureConnection() {
    if (this.client) return;
    this.connState = 'connecting';
    this.client = new WSClient(this.serverUrl);
    this._bindCallbacks();
  }

  _bindCallbacks() {
    const c = this.client;
    c.on('_open', () => {
      if (this.client !== c) return;
      if (this.connState === 'reconnecting') {
        this.client.reconnect(this.gameId, this.token);
        return;
      }
      this.connState = 'connected';
      this._notify();
    });
    c.on('_error', () => { if (this.client !== c) return; this._handleDisconnect('连接失败'); });
    c.on('_close', () => { if (this.client !== c) return; this._handleDisconnect('连接断开'); });
    c.on('waiting', () => {
      this.matchState = this.mode === 'quick' ? 'quick_waiting' : 'room_hosting';
      this.startedAt = Date.now();
      this._clearIdleTimer();
      this._notify();
    });
    c.on('room_created', (msg) => {
      this.roomId = msg.roomId;
      this.matchState = 'room_hosting';
      this.startedAt = Date.now();
      this._clearIdleTimer();
      this._notify();
    });
    c.on('room_not_found', () => { this._setIdle('房间不存在'); });
    c.on('room_full', () => { this._setIdle('房间已满'); });
    c.on('match_cancelled', () => { this._setIdle(null); });
    c.on('game_start', (msg) => {
      this.gameId = msg.gameId;
      this.token = msg.token;
      this.seat = msg.player;
      this._persistReconnect();
      if (typeof this.onGameStart === 'function') this.onGameStart(msg);
    });
    c.on('reconnect_ok', (msg) => {
      this._clearReconnectTimers();
      this.connState = 'connected';
      this.matchState = 'in_game';
      this.seat = msg.player;
      this._persistReconnect();
      if (this.gameHandler) {
        this.gameHandler.handleServerMessage({ type: 'state', state: msg.state });
      } else if (typeof this.onGameStart === 'function') {
        this.onGameStart({ player: msg.player, state: msg.state, gameId: this.gameId, token: this.token });
      }
      this._notify();
    });
    c.on('reconnect_failed', (msg) => {
      this._handleReconnectGiveUp(msg.reason);
    });
    c.on('opponent_disconnected', (msg) => {
      if (this.gameHandler) this.gameHandler.handleServerMessage(msg);
    });
    c.on('opponent_reconnected', (msg) => {
      if (this.gameHandler) this.gameHandler.handleServerMessage(msg);
    });
    c.on('state', (msg) => { if (this.gameHandler) this.gameHandler.handleServerMessage(msg); });
    c.on('game_end', (msg) => {
      this._clearReconnect();
      if (this.gameHandler) this.gameHandler.handleServerMessage(msg);
    });
    c.on('opponent_left', (msg) => {
      if (this.gameHandler) { this.gameHandler.handleServerMessage(msg); return; }
      this._setIdle('对手已离开');
    });
    c.on('chat_message', (msg) => {
      if (msg.from === 'me') return;
      this.chatStore.add({ from: msg.from, text: msg.text, scope: msg.scope, ts: msg.ts });
    });
  }

  _setIdle(msg) {
    this.matchState = 'idle';
    this.startedAt = null;
    this.errorMsg = msg || '';
    this._startIdleTimer();
    this._notify();
  }

  _handleDisconnect(msg) {
    if (this.gameId) {
      if (this.connState === 'reconnecting') {
        this._scheduleNextAttempt();
      } else {
        this._beginReconnect();
      }
      return;
    }
    this.connState = 'disconnected';
    this.matchState = 'idle';
    this.startedAt = null;
    this.errorMsg = msg;
    this.client = null;
    this.gameHandler = null;
    this._clearIdleTimer();
    this._notify();
  }

  _beginReconnect() {
    this.connState = 'reconnecting';
    this.matchState = 'in_game';
    this.reconnectAttempt = 0;
    this.errorMsg = '';
    this.client = null;
    this._clearReconnectTimers();
    this.reconnectDeadlineTimer = setTimeout(
      () => this._handleReconnectGiveUp('timeout'), this.RECONNECT_WINDOW_MS);
    this._notify();
    this._attemptReconnect();
  }

  resumeFromStorage() {
    const r = this._loadReconnect();
    if (!r) return false;
    this.gameId = r.gameId;
    this.token = r.token;
    this.seat = r.seat;
    this.connState = 'reconnecting';
    this.matchState = 'in_game';
    this.reconnectAttempt = 0;
    this.errorMsg = '';
    this.client = null;
    this._clearReconnectTimers();
    const windowMs = Math.max(0, r.expiresAt - Date.now());
    this.reconnectDeadlineTimer = setTimeout(
      () => this._handleReconnectGiveUp('timeout'), windowMs);
    this._notify();
    this._attemptReconnect();
    return true;
  }

  _attemptReconnect() {
    this.client = new WSClient(this.serverUrl);
    this._bindCallbacks();
  }

  _scheduleNextAttempt() {
    this.client = null;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    const idx = Math.min(this.reconnectAttempt, this.RECONNECT_BACKOFF.length - 1);
    const delay = this.RECONNECT_BACKOFF[idx];
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => this._attemptReconnect(), delay);
  }

  _handleReconnectGiveUp(reason) {
    this._clearReconnectTimers();
    this._clearReconnect();
    this.clearGameHandler();
    if (this.client) { try { this.client.close(); } catch (e) {} this.client = null; }
    this._setIdle('连接已断开');
    if (typeof this.onReconnectGiveUp === 'function') this.onReconnectGiveUp(reason);
  }

  _clearReconnectTimers() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.reconnectDeadlineTimer) { clearTimeout(this.reconnectDeadlineTimer); this.reconnectDeadlineTimer = null; }
  }

  _persistReconnect() {
    if (typeof localStorage === 'undefined' || !this.gameId || !this.token) return;
    try {
      localStorage.setItem(this.RECONNECT_KEY, JSON.stringify({
        gameId: this.gameId, token: this.token, seat: this.seat,
        expiresAt: Date.now() + this.RECONNECT_WINDOW_MS,
      }));
    } catch (e) {}
  }

  _loadReconnect() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(this.RECONNECT_KEY);
      if (!raw) return null;
      const r = JSON.parse(raw);
      if (!r || !r.gameId || !r.token || typeof r.expiresAt !== 'number') return null;
      if (Date.now() >= r.expiresAt) { this._clearReconnect(); return null; }
      return r;
    } catch (e) { return null; }
  }

  _clearReconnect() {
    this.gameId = null;
    this.token = null;
    this.seat = null;
    if (typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(this.RECONNECT_KEY); } catch (e) {}
    }
  }

  _startIdleTimer() {
    this._clearIdleTimer();
    this.idleTimer = setTimeout(() => { this.disconnect(); }, this.IDLE_TIMEOUT_MS);
  }

  _clearIdleTimer() {
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
  }

  disconnect() {
    this._clearReconnectTimers();
    if (this.client) { this.client.close(); this.client = null; }
    this.connState = 'disconnected';
    this.matchState = 'idle';
    this.startedAt = null;
    this.errorMsg = '';
    this.gameHandler = null;
    this._clearReconnect();
    this._clearIdleTimer();
    this._notify();
  }

  sendCommand(cmd) { if (this.client) this.client.send(cmd); }
  sendConcede() { if (this.client) this.client.sendConcede(); }
  sendChat(text, scope) { if (this.client) this.client.sendChat(text, scope); }

  registerGameHandler(handler) {
    this.gameHandler = handler;
    this.matchState = 'in_game';
    this._clearIdleTimer();
    this._notify();
  }

  clearGameHandler() { this.gameHandler = null; }

  subscribe(listener) { this.listeners.add(listener); }
  unsubscribe(listener) { this.listeners.delete(listener); }
  _notify() { this.listeners.forEach(l => l()); }

  joinQuickMatch(deck) {
    this.mode = 'quick';
    this.deck = deck;
    this.errorMsg = '';
    this.ensureConnection();
    this.client.joinMatch(deck);
  }

  createRoom(deck) {
    this.mode = 'room';
    this.deck = deck;
    this.errorMsg = '';
    this.ensureConnection();
    this.client.createRoom(deck);
  }

  joinRoom(roomId, deck) {
    this.mode = 'room';
    this.deck = deck;
    this.errorMsg = '';
    this.matchState = 'room_joining';
    this.ensureConnection();
    this.client.joinRoom(roomId.toUpperCase(), deck);
  }

  cancelMatch() { if (this.client) { this.client.cancel(); } }
}

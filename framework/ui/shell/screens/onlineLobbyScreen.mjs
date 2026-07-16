// framework/ui/shell/screens/onlineLobbyScreen.mjs — 联网大厅屏（游戏无关）。
// 卡组/预设/store/规则/theme 块全部构造注入；网络状态走 app.net（NetManager 单例）。
// 不 import 配置层、无 hex、无游戏专属字符串。文案走 theme.online / theme.chat。
export class OnlineLobbyScreen {
  constructor(app, cards, presets, deckStore, deckRules, theme) {
    this.app = app;
    this.cards = cards || [];
    this.presets = presets || [];
    this.deckStore = deckStore;
    this.deckRules = deckRules;
    this.theme = theme || {};
    this.cardIndex = new Map(this.cards.map((c) => [c.id, c]));
    this.selectedDeckId = null;
    this.container = null;
    this._chatUnsub = null;
    this._renderListener = null;
  }

  _availableDecks() {
    const presets = this.presets || [];
    const user = this.deckStore ? this.deckStore.loadDecks() : [];
    return [
      ...presets.map((d) => ({ id: d.id, name: d.name, cardIds: d.cardIds, preset: true })),
      ...user.map((d) => ({ id: d.id, name: d.name, cardIds: d.cardIds, preset: false })),
    ];
  }

  _deckValid(deck) {
    if (deck.preset) return true;
    if (!this.deckRules) return true;
    const result = this.deckRules.validate(deck.cardIds || [], this.cardIndex);
    return result.valid;
  }

  _selectedDeckObj() {
    const list = this._availableDecks();
    if (this.selectedDeckId == null && list.length) this.selectedDeckId = list[0].id;
    const deck = list.find((d) => d.id === this.selectedDeckId);
    return deck ? { name: deck.name, cardIds: deck.cardIds } : null;
  }

  mount(container) {
    this.container = container;
    if (this.app.net && this.app.net.connState === 'disconnected') {
      this.app.net.ensureConnection();
    }
    if (this.app.net) {
      this._renderListener = () => this._render();
      this.app.net.subscribe(this._renderListener);
    }
    if (this.app.net && this.app.net.chatStore) {
      this._chatUnsub = this.app.net.chatStore.subscribe(() => this._renderChat());
    }
    this._render();
  }

  unmount() {
    if (this._renderListener && this.app.net) {
      this.app.net.unsubscribe(this._renderListener);
      this._renderListener = null;
    }
    if (this._chatUnsub) { this._chatUnsub(); this._chatUnsub = null; }
    this.container = null;
  }

  _startQuickMatch() {
    const deck = this._selectedDeckObj();
    if (deck) this.app.net.joinQuickMatch(deck);
  }

  _createRoom() {
    const deck = this._selectedDeckObj();
    if (deck) this.app.net.createRoom(deck);
  }

  _joinRoom() {
    const input = document.getElementById('room-input');
    const roomId = ((input && input.value) || '').trim().toUpperCase();
    if (!roomId) return;
    const deck = this._selectedDeckObj();
    if (deck) this.app.net.joinRoom(roomId, deck);
  }

  _cancelMatch() { this.app.net.cancelMatch(); }
  _retry() { this.app.net.ensureConnection(); }

  _sendChat() {
    const input = document.getElementById('chat-input');
    const text = ((input && input.value) || '').trim();
    if (!text) return;
    this._addLocalChat(text, 'lobby');
    this.app.net.sendChat(text, 'lobby');
    input.value = '';
  }

  _sendPreset(text) {
    this._addLocalChat(text, 'lobby');
    this.app.net.sendChat(text, 'lobby');
  }

  _addLocalChat(text, scope) {
    if (this.app.net && this.app.net.chatStore) {
      const connected = this.app.net.connState === 'connected';
      this.app.net.chatStore.add({ from: 'me', text, scope, ts: Date.now(), pending: !connected });
    }
  }

  _render() {
    if (!this.container) return;
    const L = (this.theme.online && this.theme.online.lobby) || {};
    const { connState, matchState } = this.app.net;
    const connected = connState === 'connected';
    const title = L.title || '联网对战';
    const backLabel = L.backLabel || '返回主页';

    this.container.innerHTML = `
      <div class="lobby-screen">
        <div class="lobby-header">
          <button class="btn" id="btn-home">← ${this._esc(backLabel)}</button>
          <h2 class="section-title" style="margin:0">${this._esc(title)}</h2>
        </div>
        <div class="lobby-body">
          <p class="lobby-label">你的卡组：</p>
          <select class="lobby-deck-select" id="deck-select"></select>
          <div class="lobby-modules">
            <div class="lobby-module">
              <div class="lobby-module-title">${this._esc(L.quickMatchLabel || '快速匹配')}</div>
              <button class="btn lobby-action-btn" id="btn-quick" ${connected && matchState === 'idle' ? '' : 'disabled'}>${this._esc(L.startQuickMatch || '开始匹配')}</button>
              <div class="lobby-module-status">${this._renderModuleStatus('quick')}</div>
            </div>
            <div class="lobby-module">
              <div class="lobby-module-title">${this._esc(L.createRoomLabel || '房间对战')}</div>
              <button class="btn lobby-action-btn" id="btn-create" ${connected && matchState === 'idle' ? '' : 'disabled'}>${this._esc(L.createRoomLabel || '创建房间')}</button>
              <span class="room-join-row">${this._esc(L.roomIdPlaceholder || '房间号')}：<input id="room-input" maxlength="4" placeholder="X4K9" ${connected ? '' : 'disabled'}><button class="btn" id="btn-join" ${connected && matchState === 'idle' ? '' : 'disabled'}>${this._esc(L.joinRoomLabel || '加入')}</button></span>
              <div class="lobby-module-status">${this._renderModuleStatus('room')}</div>
            </div>
          </div>
        </div>
        ${this._renderChatPanel()}
      </div>
    `;
    this._renderDeckSelect();
    this._bindEvents();
  }

  _renderModuleStatus(moduleType) {
    const L = (this.theme.online && this.theme.online.lobby) || {};
    const { connState, matchState, roomId, errorMsg } = this.app.net;

    if (connState === 'connecting' || connState === 'reconnecting') return '';

    if (connState === 'disconnected') {
      return `<p class="status-info">${this._esc(errorMsg || '连接已断开')}</p>`;
    }

    if (matchState === 'in_game') {
      return `<p class="status-info">游戏中...</p>`;
    }

    if (moduleType === 'quick') {
      if (matchState === 'quick_waiting') {
        return `<p class="status-wait">${this._esc(L.waitingLabel || '正在寻找对手…')}</p><button class="btn" id="btn-cancel">${this._esc(L.cancelLabel || '取消')}</button>`;
      }
      if (errorMsg && matchState === 'idle') {
        return `<p class="status-error">${this._esc(errorMsg)}</p>`;
      }
      return `<p class="status-info">点击「开始匹配」寻找对手</p>`;
    }

    if (moduleType === 'room') {
      if (matchState === 'room_hosting') {
        return `<p class="status-room">房间号：<span class="room-code">${this._esc(roomId || '')}</span></p><p class="status-wait">${this._esc(L.waitingLabel || '等待对手加入…')}</p><button class="btn" id="btn-cancel">${this._esc(L.cancelLabel || '取消')}</button>`;
      }
      if (matchState === 'room_joining') {
        return `<p class="status-wait">正在加入房间…</p>`;
      }
      if (errorMsg && matchState === 'idle') {
        return `<p class="status-error">${this._esc(errorMsg)}</p>`;
      }
      return `<p class="status-info">创建房间或输入房间号加入</p>`;
    }

    return '';
  }

  _renderChatPanel() {
    const chatCfg = this.theme.chat || {};
    const labels = chatCfg.labels || {};
    const presets = (chatCfg.presets && chatCfg.presets.lobby) || [];
    const title = labels.title || '聊天';
    const placeholder = labels.placeholder || '输入消息...';
    const sendLabel = labels.send || '发送';
    const msgs = this.app.net.chatStore ? this.app.net.chatStore.get().filter((m) => m.scope === 'lobby') : [];
    const msgsHtml = msgs.map((m) => {
      let cls = m.from === 'system' ? 'chat-msg-system' : m.from === 'me' ? 'chat-msg-me' : 'chat-msg-opp';
      if (m.pending) cls += ' chat-msg-pending';
      return `<div class="chat-msg ${cls}">${this._esc(m.text)}${m.pending ? ' ⏳' : ''}</div>`;
    }).join('');
    const presetsHtml = presets.map((p) => `<button class="btn chat-preset-btn" data-preset="${this._esc(p)}">${this._esc(p)}</button>`).join('');
    return `
      <div class="lobby-chat-panel">
        <div class="chat-header">${this._esc(title)} (${msgs.length})</div>
        <div class="chat-messages" id="chat-messages">${msgsHtml}</div>
        <div class="chat-input-row">
          <input id="chat-input" placeholder="${this._esc(placeholder)}" maxlength="${chatCfg.maxLen || 200}">
          <button class="btn" id="btn-chat-send">${this._esc(sendLabel)}</button>
        </div>
        ${presetsHtml ? `<div class="chat-presets">${presetsHtml}</div>` : ''}
      </div>
    `;
  }

  _renderChat() {
    const panel = document.getElementById('chat-messages');
    if (!panel || !this.app.net.chatStore) return;
    const msgs = this.app.net.chatStore.get().filter((m) => m.scope === 'lobby');
    const msgsHtml = msgs.map((m) => {
      let cls = m.from === 'system' ? 'chat-msg-system' : m.from === 'me' ? 'chat-msg-me' : 'chat-msg-opp';
      if (m.pending) cls += ' chat-msg-pending';
      return `<div class="chat-msg ${cls}">${this._esc(m.text)}${m.pending ? ' ⏳' : ''}</div>`;
    }).join('');
    panel.innerHTML = msgsHtml;
    panel.scrollTop = panel.scrollHeight;
    // 头部计数同步
    const header = panel.parentElement && panel.parentElement.querySelector('.chat-header');
    if (header) {
      const title = (this.theme.chat && this.theme.chat.labels && this.theme.chat.labels.title) || '聊天';
      header.textContent = `${title} (${msgs.length})`;
    }
  }

  _renderDeckSelect() {
    const select = document.getElementById('deck-select');
    if (!select) return;
    const list = this._availableDecks();
    if (this.selectedDeckId == null && list.length) this.selectedDeckId = list[0].id;
    select.innerHTML = '';
    list.forEach((deck) => {
      const valid = this._deckValid(deck);
      const opt = document.createElement('option');
      opt.value = deck.id;
      opt.textContent = `${deck.preset ? '🔒 ' : ''}${deck.name}${valid ? '' : '（未完成）'}`;
      opt.disabled = !valid;
      if (deck.id === this.selectedDeckId) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', (e) => {
      this.selectedDeckId = e.target.value;
    });
  }

  _bindEvents() {
    const home = document.getElementById('btn-home');
    if (home) home.addEventListener('click', () => this.app.navigate('home'));
    const cancel = document.getElementById('btn-cancel');
    if (cancel) cancel.addEventListener('click', () => this._cancelMatch());
    const btnQuick = document.getElementById('btn-quick');
    if (btnQuick) btnQuick.addEventListener('click', () => this._startQuickMatch());
    const btnCreate = document.getElementById('btn-create');
    if (btnCreate) btnCreate.addEventListener('click', () => this._createRoom());
    const btnJoin = document.getElementById('btn-join');
    if (btnJoin) btnJoin.addEventListener('click', () => this._joinRoom());
    const btnChatSend = document.getElementById('btn-chat-send');
    if (btnChatSend) btnChatSend.addEventListener('click', () => this._sendChat());
    const chatInput = document.getElementById('chat-input');
    if (chatInput) chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') this._sendChat(); });
    document.querySelectorAll('.chat-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._sendPreset(btn.dataset.preset));
    });
  }

  _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

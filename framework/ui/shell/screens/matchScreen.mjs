// framework/ui/shell/screens/matchScreen.mjs — PVE 起局设置屏（游戏无关）。
// 卡组/预设/store/theme 块全部构造注入；文案走 theme.match/theme.settings。
// 不 import 配置层、无 hex、无游戏专属字符串。
export class MatchScreen {
  constructor(app, cards, presets, deckStore, theme) {
    this.app = app;
    this.cards = cards || [];
    this.presets = presets || [];
    this.store = deckStore;
    this.theme = theme || {};
    this.container = null;
    this.sel = { playerDeckId: null, opponentDeckId: null, difficulty: 'medium' };
  }

  mount(container) {
    this.container = container;
    const pd = this._playerDecks();
    const od = this._opponentDecks();
    if (!this.sel.playerDeckId && pd.length) this.sel.playerDeckId = pd[0].id;
    if (!this.sel.opponentDeckId && od.length) this.sel.opponentDeckId = od[od.length > 1 ? 1 : 0].id;
    this._render(pd, od);
  }

  unmount() { this.container = null; }

  _esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  _labels() { return (this.theme.match && this.theme.match.labels) || {}; }
  _difficultyLabels() {
    return (this.theme.settings && this.theme.settings.labels && this.theme.settings.labels.difficulty)
      || { easy: '简单', medium: '普通', hard: '困难', expert: '专家' };
  }

  _playerDecks() {
    const user = this.store ? this.store.loadDecks() : [];
    return [
      ...user.map((d) => ({ ...d, source: 'user' })),
      ...this.presets.map((d) => ({ ...d, source: 'preset' })),
    ];
  }
  _opponentDecks() { return this.presets.map((d) => ({ ...d, source: 'preset' })); }

  _deckName(d) { return d.shortName || d.name || d.id; }
  _deckValid(d) { return Array.isArray(d.cardIds) && d.cardIds.length >= 30; }

  _buildChip(d, selId, role) {
    const valid = this._deckValid(d);
    const selected = d.id === selId;
    const chip = document.createElement('button');
    chip.className = 'deck-chip' + (selected ? ' selected' : '');
    chip.type = 'button';
    chip.dataset.role = role;
    chip.dataset.id = d.id;
    if (!valid) chip.disabled = true;

    const nameEl = document.createElement('span');
    nameEl.className = 'deck-chip-name';
    nameEl.textContent = this._deckName(d) + (d.source === 'preset' ? '（预设）' : '');
    chip.appendChild(nameEl);

    const countEl = document.createElement('span');
    countEl.className = 'deck-chip-count';
    countEl.textContent = (d.cardIds ? d.cardIds.length : 0) + ' 张';
    chip.appendChild(countEl);

    if (d.faction != null) {
      chip.style.borderLeftColor = 'var(--faction-' + d.faction + ')';
    }
    return chip;
  }

  _render(pd, od) {
    const L = this._labels();
    const diff = this._difficultyLabels();
    const diffKeys = ['easy', 'medium', 'hard', 'expert'].filter((k) => diff[k] != null);
    const noDeck = !pd.length || !od.length;
    const startDisabled = noDeck || !this.sel.playerDeckId || !this.sel.opponentDeckId;

    this.container.innerHTML = '';
    const screen = document.createElement('div');
    screen.className = 'screen match-screen';

    const title = document.createElement('h2');
    title.className = 'match-title';
    title.textContent = L.title || '对战';
    screen.appendChild(title);

    const body = document.createElement('div');
    body.className = 'match-body';

    // ── decks column ──
    const decksCol = document.createElement('div');
    decksCol.className = 'match-decks';

    const playerLabel = document.createElement('div');
    playerLabel.className = 'match-label';
    playerLabel.textContent = L.selectDeck || '你的卡组';
    decksCol.appendChild(playerLabel);

    const playerGrid = document.createElement('div');
    playerGrid.className = 'deck-chip-grid';
    pd.forEach((d) => playerGrid.appendChild(this._buildChip(d, this.sel.playerDeckId, 'player')));
    decksCol.appendChild(playerGrid);

    const oppLabel = document.createElement('div');
    oppLabel.className = 'match-label';
    oppLabel.textContent = L.selectOpponent || '对手卡组';
    decksCol.appendChild(oppLabel);

    const oppGrid = document.createElement('div');
    oppGrid.className = 'deck-chip-grid';
    od.forEach((d) => oppGrid.appendChild(this._buildChip(d, this.sel.opponentDeckId, 'opponent')));
    decksCol.appendChild(oppGrid);

    body.appendChild(decksCol);

    // ── controls column ──
    const controls = document.createElement('div');
    controls.className = 'match-controls';

    const diffWrap = document.createElement('div');
    diffWrap.className = 'match-difficulty';

    const diffLabel = document.createElement('label');
    diffLabel.className = 'match-label';
    diffLabel.textContent = L.selectDifficulty || '难度';
    diffWrap.appendChild(diffLabel);

    const diffSelect = document.createElement('select');
    diffSelect.className = 'difficulty-select';
    diffKeys.forEach((k) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = diff[k];
      if (this.sel.difficulty === k) opt.selected = true;
      diffSelect.appendChild(opt);
    });
    diffSelect.addEventListener('change', (e) => {
      this.sel.difficulty = e.target.value;
    });
    diffWrap.appendChild(diffSelect);

    controls.appendChild(diffWrap);

    const firstPlayerWrap = document.createElement('div');
    firstPlayerWrap.className = 'match-first-player';

    const firstPlayerLabel = document.createElement('label');
    firstPlayerLabel.className = 'match-label';
    firstPlayerLabel.textContent = L.firstPlayer || '先手';
    firstPlayerWrap.appendChild(firstPlayerLabel);

    const firstPlayerButtons = document.createElement('div');
    firstPlayerButtons.className = 'first-player-buttons';

    const playerFirstBtn = document.createElement('button');
    playerFirstBtn.className = 'first-player-btn' + (this.sel.firstPlayer === 'ai' ? '' : ' selected');
    playerFirstBtn.type = 'button';
    playerFirstBtn.dataset.first = 'player';
    playerFirstBtn.textContent = L.playerFirst || '我先手';
    firstPlayerButtons.appendChild(playerFirstBtn);

    const aiFirstBtn = document.createElement('button');
    aiFirstBtn.className = 'first-player-btn' + (this.sel.firstPlayer === 'ai' ? ' selected' : '');
    aiFirstBtn.type = 'button';
    aiFirstBtn.dataset.first = 'ai';
    aiFirstBtn.textContent = L.aiFirst || 'AI先手';
    firstPlayerButtons.appendChild(aiFirstBtn);

    firstPlayerWrap.appendChild(firstPlayerButtons);
    controls.appendChild(firstPlayerWrap);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'match-start-btn';
    startBtn.textContent = L.start || '开战';
    if (startDisabled) startBtn.disabled = true;
    if (!startDisabled) startBtn.addEventListener('click', () => this._start(pd, od));
    controls.appendChild(startBtn);

    body.appendChild(controls);
    screen.appendChild(body);
    this.container.appendChild(screen);

    // ── chip click handlers ──
    playerGrid.querySelectorAll('.deck-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.disabled) return;
        this.sel.playerDeckId = chip.dataset.id;
        playerGrid.querySelectorAll('.deck-chip').forEach((c) => c.classList.remove('selected'));
        chip.classList.add('selected');
        this._updateStartButton(pd, od, startBtn);
      });
    });
    oppGrid.querySelectorAll('.deck-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.disabled) return;
        this.sel.opponentDeckId = chip.dataset.id;
        oppGrid.querySelectorAll('.deck-chip').forEach((c) => c.classList.remove('selected'));
        chip.classList.add('selected');
        this._updateStartButton(pd, od, startBtn);
      });
    });

    firstPlayerButtons.querySelectorAll('.first-player-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        firstPlayerButtons.querySelectorAll('.first-player-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.sel.firstPlayer = btn.dataset.first;
      });
    });
  }

  _updateStartButton(pd, od, btn) {
    const disabled = !pd.length || !od.length || !this.sel.playerDeckId || !this.sel.opponentDeckId;
    btn.disabled = disabled;
    if (!disabled && !btn._bound) {
      btn._bound = true;
      btn.addEventListener('click', () => this._start(pd, od));
    }
  }

  _start(pd, od) {
    const player = pd.find((d) => d.id === this.sel.playerDeckId) || pd[0];
    const opponent = od.find((d) => d.id === this.sel.opponentDeckId) || od[0];
    if (!player || !opponent) return;
    this.app.navigate('battle', {
      playerDeck: { name: this._deckName(player), cardIds: [...player.cardIds] },
      opponentDeck: { name: this._deckName(opponent), cardIds: [...opponent.cardIds] },
      difficulty: this.sel.difficulty,
      firstPlayer: this.sel.firstPlayer || 'player',
    });
  }
}

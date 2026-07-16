// framework/ui/shell/screens/profileScreen.mjs — 战绩屏。用户名 + 四块统计（总览/按卡组/按难度/最近对局）。
// store 注入；难度显示名走注入的 difficultyLabels（来自 theme.settings.labels.difficulty）。不 import 配置层、无 hex、无游戏字符串。
import { computeStats } from '../stores/recordStore.mjs';

const RESULT_META = {
  win: { label: '胜', cls: 'ok' },
  loss: { label: '负', cls: 'bad' },
  draw: { label: '平', cls: 'neutral' },
};

export class ProfileScreen {
  constructor(app, profileStore, recordStore, profileTheme, difficultyLabels) {
    this.app = app;
    this.profileStore = profileStore;
    this.recordStore = recordStore;
    this.theme = profileTheme || {};
    this.diffLabels = difficultyLabels || {};
    this.container = null;
    this._saveTimer = 0;
  }

  mount(container) {
    this.container = container;
    this._render();
  }

  unmount() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = 0; }
    this.container = null;
  }

  _render() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = 0; }
    const title = this.theme.title || '个人中心';
    const profile = this.profileStore.loadProfile();
    const displayName = profile.username || this.theme.defaultUsername || '玩家';
    const records = this.recordStore.loadRecords();
    const stats = computeStats(records);
    this.container.innerHTML = `
      <div class="screen profile-screen">
        <div class="profile-header"><h2>${this._esc(title)}</h2></div>

        <div class="profile-card">
          <label class="profile-field">
            <span class="setting-label">用户名</span>
            <input class="profile-name-input" maxlength="16" value="${this._esc(displayName)}" />
          </label>
          <button class="btn profile-save">保存</button>
        </div>

        <h3 class="section-title">战绩总览</h3>
        ${this._overview(stats.total)}

        <h3 class="section-title">按卡组</h3>
        ${this._statTable(stats.byDeck)}

        <h3 class="section-title">按难度</h3>
        ${this._statTable(stats.byDifficulty.map((d) => ({ ...d, name: this.diffLabels[d.difficulty] || d.difficulty })))}

        <h3 class="section-title">最近对局</h3>
        ${this._recentList(records)}

        <div class="settings-buttons">
          <button class="btn secondary profile-clear">清空战绩</button>
        </div>
      </div>`;
    this._bindEvents();
  }

  _overview(total) {
    if (!total.games) return `<div class="deck-empty">暂无战绩</div>`;
    return `<div class="profile-overview">
      <div class="stat-cell"><span class="stat-num">${total.wins}</span><span class="stat-cap">胜</span></div>
      <div class="stat-cell"><span class="stat-num">${total.losses}</span><span class="stat-cap">负</span></div>
      <div class="stat-cell"><span class="stat-num">${total.draws}</span><span class="stat-cap">平</span></div>
      <div class="stat-cell"><span class="stat-num">${total.winRate}%</span><span class="stat-cap">胜率</span></div>
    </div>`;
  }

  _statTable(rows) {
    if (!rows || !rows.length) return `<div class="deck-empty">暂无战绩</div>`;
    const body = rows.map((r) =>
      `<div class="stat-row"><span class="stat-name">${this._esc(r.name)}</span>
        <span class="stat-detail">${r.wins}胜 ${r.losses}负 ${r.draws}平</span>
        <span class="stat-rate">${r.winRate}%</span></div>`).join('');
    return `<div class="stat-table">${body}</div>`;
  }

  _recentList(records) {
    if (!records.length) return `<div class="deck-empty">暂无战绩</div>`;
    const recent = records.slice(-10).reverse();
    const body = recent.map((r) => {
      const meta = RESULT_META[r.result] || RESULT_META.draw;
      const deck = r.playerDeckName || '未知';
      return `<div class="recent-row"><span class="deck-badge ${meta.cls}">${meta.label}</span>
        <span class="recent-deck">${this._esc(deck)}</span>
        <span class="recent-diff">${this._esc(this.diffLabels[r.difficulty] || r.difficulty || '')}</span></div>`;
    }).join('');
    return `<div class="recent-list">${body}</div>`;
  }

  _bindEvents() {
    const saveBtn = this.container.querySelector('.profile-save');
    const saveLabel = saveBtn.textContent;
    saveBtn.addEventListener('click', () => {
      const input = this.container.querySelector('.profile-name-input');
      const username = (input.value || '').trim() || (this.theme.defaultUsername || '玩家');
      this.profileStore.saveProfile({ username });
      saveBtn.textContent = '✅ 已保存';
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => { if (this.container) saveBtn.textContent = saveLabel; this._saveTimer = 0; }, 1500);
    });
    this.container.querySelector('.profile-clear').addEventListener('click', () => {
      if (window.confirm('确定清空所有战绩？此操作不可撤销。')) {
        this.recordStore.clearRecords();
        this._render();
      }
    });
  }

  _esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

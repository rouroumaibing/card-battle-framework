// framework/ui/shell/screens/settingsScreen.mjs — 设置屏。三组控件对齐 DEFAULT_SETTINGS。
// 难度/动画速度显示名走注入的 theme.settings.labels；数值范围通用可内联。不 import 配置层、无 hex、无游戏字符串。
const FALLBACK_LABELS = {
  difficulty: { easy: '简单', medium: '中等', hard: '困难' },
  animSpeed: { slow: '慢', normal: '中', fast: '快' },
};

export class SettingsScreen {
  constructor(app, settingsStore, settingsTheme) {
    this.app = app;
    this.store = settingsStore;
    this.theme = settingsTheme || {};
    const labels = this.theme.labels || {};
    this.diffLabels = { ...FALLBACK_LABELS.difficulty, ...(labels.difficulty || {}) };
    this.speedLabels = { ...FALLBACK_LABELS.animSpeed, ...(labels.animSpeed || {}) };
    this.container = null;
    this._saveTimer = 0;
  }

  mount(container) {
    this.container = container;
    const s = this.store.loadSettings();
    const title = this.theme.title || '设置';
    const diffOptions = ['easy', 'medium', 'hard'].map((k) => ({ value: k, label: this.diffLabels[k] }));
    const speedOptions = ['slow', 'normal', 'fast'].map((k) => ({ value: k, label: this.speedLabels[k] }));
    container.innerHTML = `
      <div class="screen settings-screen">
        <div class="settings-header"><h2>${this._esc(title)}</h2></div>

        <h3 class="section-title">AI 行为</h3>
        ${this._radioGroup('aiDifficulty', 'AI 难度', diffOptions, s.aiDifficulty)}
        ${this._slider('aiDelay', 'AI 出手延迟(ms)', 200, 3000, 100, s.aiDelay)}
        ${this._radioGroup('aiAnimSpeed', '动画速度', speedOptions, s.aiAnimSpeed)}

        <h3 class="section-title">玩家体验</h3>
        ${this._slider('turnTimeout', '回合时限(秒)', 10, 120, 5, s.turnTimeout)}
        ${this._slider('startHandSize', '起手手牌', 1, 6, 1, s.startHandSize)}

        <h3 class="section-title">对战规则</h3>
        ${this._slider('baseHealth', '基地生命', 10, 40, 1, s.baseHealth)}
        ${this._slider('startPower', '初始能量', 1, 10, 1, s.startPower)}
        ${this._slider('maxPower', '能量上限', 5, 20, 1, s.maxPower)}
        ${this._slider('maxTurns', '最大回合', 20, 100, 5, s.maxTurns)}

        <div class="settings-buttons">
          <button class="btn settings-save">保存</button>
          <button class="btn secondary settings-reset">恢复默认</button>
        </div>
      </div>`;
    this._bindEvents();
  }

  unmount() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = 0; }
    this.container = null;
  }

  _radioGroup(field, label, options, current) {
    const btns = options.map((o) =>
      `<button class="diff-radio-btn ${o.value === current ? 'active' : ''}" data-field="${field}" data-value="${o.value}">${this._esc(o.label)}</button>`).join('');
    return `<div class="setting-row"><span class="setting-label">${this._esc(label)}</span>
      <div class="diff-radio" data-field="${field}">${btns}</div></div>`;
  }

  _slider(field, label, min, max, step, current) {
    return `<div class="setting-row"><span class="setting-label">${this._esc(label)}</span>
      <input class="setting-slider" type="range" data-field="${field}" min="${min}" max="${max}" step="${step}" value="${current}" />
      <span class="setting-value" data-value-for="${field}">${current}</span></div>`;
  }

  _collect() {
    const out = {};
    this.container.querySelectorAll('.setting-slider').forEach((el) => { out[el.dataset.field] = Number(el.value); });
    this.container.querySelectorAll('.diff-radio').forEach((grp) => {
      const active = grp.querySelector('.diff-radio-btn.active');
      if (active) out[grp.dataset.field] = active.dataset.value;
    });
    return out;
  }

  _bindEvents() {
    this.container.querySelectorAll('.setting-slider').forEach((el) => {
      el.addEventListener('input', () => {
        const out = this.container.querySelector(`[data-value-for="${el.dataset.field}"]`);
        if (out) out.textContent = el.value;
      });
    });
    this.container.querySelectorAll('.diff-radio').forEach((grp) => {
      grp.querySelectorAll('.diff-radio-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          grp.querySelectorAll('.diff-radio-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        });
      });
    });
    const saveBtn = this.container.querySelector('.settings-save');
    const saveLabel = saveBtn.textContent;
    saveBtn.addEventListener('click', () => {
      this.store.saveSettings(this._collect());
      saveBtn.textContent = '✅ 已保存';
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => { if (this.container) saveBtn.textContent = saveLabel; this._saveTimer = 0; }, 1500);
    });
    this.container.querySelector('.settings-reset').addEventListener('click', () => {
      const d = this.store.DEFAULT_SETTINGS;
      this.container.querySelectorAll('.setting-slider').forEach((el) => {
        el.value = d[el.dataset.field];
        const out = this.container.querySelector(`[data-value-for="${el.dataset.field}"]`);
        if (out) out.textContent = el.value;
      });
      this.container.querySelectorAll('.diff-radio').forEach((grp) => {
        const field = grp.dataset.field;
        grp.querySelectorAll('.diff-radio-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.value === d[field]);
        });
      });
    });
  }

  _esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

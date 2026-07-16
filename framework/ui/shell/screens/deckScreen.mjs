// framework/ui/shell/screens/deckScreen.mjs — 卡组屏（list/editor 双视图）。
// 卡池/预设/store/规则/theme 块全部构造注入；校验走注入的 deckRules。不 import 配置层、无 hex、无游戏字符串。
import { CardRenderer } from '../cardRenderer.mjs';
import { computeFactionFacet, matchCost, COST_BUCKETS } from './galleryScreen.mjs';

export class DeckScreen {
  constructor(app, cards, presets, deckStore, deckRules, theme) {
    this.app = app;
    this.cards = cards || [];
    this.presets = presets || [];
    this.store = deckStore;
    this.rules = deckRules;
    this.theme = theme || {};
    this.renderer = new CardRenderer();
    this.cardIndex = new Map(this.cards.map((c) => [c.id, c]));
    this.view = 'list';
    this.draft = null;
    this.filter = { faction: 'all', cost: 'all' };
    this.container = null;
  }

  mount(container) {
    this.container = container;
    if (this.view === 'editor' && this.draft) this._renderEditor();
    else this._renderList();
  }

  unmount() { this.container = null; }

  _esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---------- 列表视图 ----------
  _renderList() {
    this.view = 'list';
    this.draft = null;
    const title = (this.theme.deck && this.theme.deck.title) || '卡组';
    const decks = this.store.loadDecks();
    const myRows = decks.length
      ? decks.map((d) => this._deckRow(d, false)).join('')
      : `<div class="deck-empty">还没有卡组，点击「+ 新建卡组」开始组建。</div>`;
    const presetRows = this.presets.map((d) => this._deckRow(d, true)).join('');
    this.container.innerHTML = `
      <div class="screen deck-screen">
        <div class="deck-header"><h2>${this._esc(title)}</h2>
          <button class="btn deck-new-btn">+ 新建卡组</button></div>
        <h3 class="deck-section-title">我的卡组</h3>
        <div class="deck-list" data-kind="mine">${myRows}</div>
        <h3 class="deck-section-title">预设卡组</h3>
        <div class="deck-list" data-kind="preset">${presetRows}</div>
      </div>`;
    this.container.querySelector('.deck-new-btn').addEventListener('click', () => {
      this.draft = { id: this.store.genDeckId(), name: '新卡组', cardIds: [] };
      this._renderEditor();
    });
    this.container.querySelectorAll('.deck-row').forEach((row) => {
      const id = row.dataset.id;
      const isPreset = row.dataset.preset === '1';
      const btnEdit = row.querySelector('[data-act="edit"]');
      const btnCopy = row.querySelector('[data-act="copy"]');
      const btnDel = row.querySelector('[data-act="delete"]');
      if (btnEdit) btnEdit.addEventListener('click', () => {
        const deck = this.store.getDeckById(id);
        if (deck) { this.draft = { id: deck.id, name: deck.name, cardIds: [...deck.cardIds] }; this._renderEditor(); }
      });
      if (btnCopy) btnCopy.addEventListener('click', () => this._copyDeck(id, isPreset));
      if (btnDel) btnDel.addEventListener('click', () => {
        this._showConfirm('确定删除该卡组？', () => {
          try { this.store.deleteDeck(id); this._renderList(); }
          catch (e) { console.error('[deckScreen] delete failed:', e); this._renderList(); }
        });
      });
    });
  }

  _deckRow(deck, isPreset) {
    const cardIds = Array.isArray(deck.cardIds) ? deck.cardIds : [];
    const res = this.rules.validate(cardIds, this.cardIndex);
    const badge = res.valid
      ? `<span class="deck-badge ok">合法</span>`
      : `<span class="deck-badge bad">${res.counts.total === this.rules.size ? '不合法' : `${res.counts.total}/${this.rules.size}`}</span>`;
    const actions = isPreset
      ? `<button class="deck-act" data-act="copy">复制</button>`
      : `<button class="deck-act" data-act="edit">编辑</button>
         <button class="deck-act" data-act="copy">复制</button>
         <button class="deck-act danger" data-act="delete">删除</button>`;
    return `<div class="deck-row" data-id="${this._esc(deck.id)}" data-preset="${isPreset ? '1' : '0'}">
      <div class="deck-row-main"><span class="deck-row-name">${this._esc(deck.name)}</span>
        <span class="deck-row-count">${cardIds.length} 张</span>${badge}</div>
      <div class="deck-row-acts">${actions}</div>
    </div>`;
  }

  _copyDeck(id, isPreset) {
    const src = isPreset ? this.presets.find((d) => d.id === id) : this.store.getDeckById(id);
    if (!src) return;
    const copy = { id: this.store.genDeckId(), name: `${src.name} 副本`, cardIds: [...src.cardIds] };
    this.store.saveDeck(copy);
    this._renderList();
  }

  _showConfirm(message, onConfirm) {
    const modal = document.createElement('div');
    modal.className = 'deck-confirm-modal';
    modal.innerHTML = `
      <div class="deck-confirm-card">
        <p class="deck-confirm-text">${this._esc(message)}</p>
        <div class="deck-confirm-actions">
          <button class="btn deck-confirm-cancel">取消</button>
          <button class="btn deck-confirm-ok">删除</button>
        </div>
      </div>`;
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.classList.contains('deck-confirm-cancel')) {
        modal.remove();
      } else if (e.target.classList.contains('deck-confirm-ok')) {
        modal.remove();
        onConfirm();
      }
    });
    document.body.appendChild(modal);
  }

  // ---------- 编辑器视图 ----------
  _renderEditor() {
    this.view = 'editor';
    this.filter = { faction: 'all', cost: 'all' };
    const factionFacet = computeFactionFacet(this.cards, this.theme);
    const row = (facet, items) =>
      `<div class="deck-filters" data-facet="${facet}">` +
      items.map((it, i) => `<button class="filter-btn ${i === 0 ? 'active' : ''}" data-value="${it.id}">${this._esc(it.label)}</button>`).join('') +
      `</div>`;
    this.container.innerHTML = `
      <div class="screen deck-editor">
        <div class="deck-editor-top">
          <button class="deck-back-btn">← 返回</button>
          <input class="deck-name-input" maxlength="20" value="${this._esc(this.draft.name)}" />
          <button class="btn deck-save-btn">保存</button>
        </div>
        ${row('faction', factionFacet)}
        ${row('cost', COST_BUCKETS)}
        <div class="deck-editor-body">
          <div class="deck-pool-grid"></div>
          <div class="deck-drawer"></div>
        </div>
      </div>`;
    this.container.querySelector('.deck-back-btn').addEventListener('click', () => this._renderList());
    this.container.querySelector('.deck-name-input').addEventListener('input', (e) => { this.draft.name = e.target.value; });
    this.container.querySelector('.deck-save-btn').addEventListener('click', () => {
      this.store.saveDeck({ id: this.draft.id, name: this.draft.name || '未命名', cardIds: [...this.draft.cardIds] });
      this._renderList();
    });
    this.container.querySelectorAll('.deck-filters').forEach((rowEl) => {
      const facet = rowEl.dataset.facet;
      rowEl.querySelectorAll('.filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.filter[facet] = btn.dataset.value;
          rowEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this._renderPool();
        });
      });
    });
    this._renderPool();
    this._renderDrawer();
  }

  _poolCards() {
    return this.cards.filter((c) => {
      if (this.filter.faction !== 'all' && c.faction !== this.filter.faction) return false;
      if (!matchCost(c.cost, this.filter.cost)) return false;
      return true;
    });
  }

  _renderPool() {
    const grid = this.container.querySelector('.deck-pool-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const pool = this._poolCards();
    if (!pool.length) { grid.innerHTML = `<div class="deck-empty">无匹配卡牌</div>`; return; }
    for (const card of pool) {
      const wrap = document.createElement('div');
      wrap.className = 'deck-pool-cell';
      const el = this.renderer.renderCard(card);
      const n = this.draft.cardIds.filter((id) => id === card.id).length;
      if (n > 0) {
        const badge = document.createElement('span');
        badge.className = 'deck-pool-count';
        badge.textContent = `×${n}`;
        wrap.appendChild(badge);
      }
      const canAdd = this.rules.canAdd(card.id, this.draft.cardIds, this.cardIndex);
      if (!canAdd) wrap.classList.add('deck-pool-maxed');
      else wrap.addEventListener('click', () => { this.draft.cardIds.push(card.id); this._renderPool(); this._renderDrawer(); });
      wrap.appendChild(el);
      grid.appendChild(wrap);
    }
  }

  _renderDrawer() {
    const drawer = this.container.querySelector('.deck-drawer');
    if (!drawer) return;
    const ids = this.draft.cardIds;
    const res = this.rules.validate(ids, this.cardIndex);
    const badge = res.valid ? `<span class="deck-badge ok">合法</span>` : `<span class="deck-badge bad">不合法</span>`;
    const curve = this.rules.manaCurve(ids, this.cardIndex);
    const maxBar = Math.max(1, ...curve);
    const curveHtml = curve.map((n, i) =>
      `<div class="curve-col"><div class="curve-bar" style="height:${Math.round((n / maxBar) * 100)}%"></div><span class="curve-label">${i === 7 ? '7+' : i}</span></div>`).join('');
    const counts = {};
    for (const id of ids) counts[id] = (counts[id] || 0) + 1;
    const uniqueIds = Object.keys(counts).sort((a, b) => {
      const ca = this.cardIndex.get(a), cb = this.cardIndex.get(b);
      return (Number(ca && ca.cost) || 0) - (Number(cb && cb.cost) || 0);
    });
    const rowsHtml = uniqueIds.map((id) => {
      const c = this.cardIndex.get(id);
      if (!c) return '';
      return `<div class="drawer-card" data-id="${this._esc(id)}">
        <span class="drawer-cost">${this._esc(c.cost)}</span>
        <span class="drawer-name">${this._esc(c.name)}</span>
        <span class="drawer-n">×${counts[id]}</span>
        <button class="drawer-remove" data-id="${this._esc(id)}">✕</button>
      </div>`;
    }).join('');
    drawer.innerHTML = `
      <div class="drawer-head"><span class="drawer-count">${ids.length}/${this.rules.size}</span>${badge}</div>
      <div class="deck-curve">${curveHtml}</div>
      <div class="drawer-list">${rowsHtml || '<div class="deck-empty">尚未加入卡牌</div>'}</div>`;
    drawer.querySelectorAll('.drawer-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const i = this.draft.cardIds.indexOf(id);
        if (i >= 0) this.draft.cardIds.splice(i, 1);
        this._renderPool(); this._renderDrawer();
      });
    });
  }
}

// framework/ui/shell/cardRenderer.mjs — 游戏无关卡面渲染。只渲染实际存在的字段。
// 不引用配置层、无 hex、无游戏专属字符串；颜色走 themeLoader 注入的 CSS 变量。
// 卡面插画路径由构造注入（artBasePath/artEnabled），不硬编码；图缺失 onerror 降级为文字卡面。
export class CardRenderer {
  constructor({ artBasePath = null, artEnabled = false } = {}) {
    this.artBasePath = artBasePath;
    this.artEnabled = artEnabled;
  }

  _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // 卡面插画元素（DOM，非 innerHTML，XSS 安全）；未启用或无路径/无 id → null。
  // 加载失败自移除，露出下层文字卡面（渐进降级）。
  _artElement(card) {
    if (!this.artEnabled || !this.artBasePath || !card?.id) return null;
    const src = `${this.artBasePath}/${card.id}.png`;
    const img = document.createElement('img');
    img.className = 'card-art';
    img.src = src;
    img.alt = card.name || card.id;
    img.addEventListener('error', () => {
      const fallback = document.createElement('span');
      fallback.className = 'art-fallback';
      fallback.textContent = card.name || card.id;
      img.replaceWith(fallback);
    });
    return img;
  }

  cardClass(card) {
    let cls = `card full-card faction-${card.faction}`;
    if (card.rarity) cls += ` rarity-${card.rarity}`;
    return cls;
  }

  cardMarkup(card) {
    const parts = [];
    parts.push(`<div class="card-cost">${this._esc(card.cost)}</div>`);
    parts.push(`<div class="card-name">${this._esc(card.name)}</div>`);
    const meta = [this._esc(card.type)];
    if (Array.isArray(card.tags) && card.tags.length) meta.push(this._esc(card.tags.join('/')));
    if (card.techLevel != null) meta.push('T' + this._esc(card.techLevel));
    parts.push(`<div class="card-meta">${meta.join(' · ')}</div>`);
    if (card.text) parts.push(`<div class="card-text">${this._esc(card.text)}</div>`);
    const stats = [];
    if (card.attack != null) stats.push(`<span class="card-attack">${this._esc(card.attack)}</span>`);
    if (card.health != null) stats.push(`<span class="card-health">${this._esc(card.health)}</span>`);
    if (stats.length) parts.push(`<div class="card-stats">${stats.join('')}</div>`);
    if (card.rarity) parts.push(`<div class="card-rarity rarity-${this._esc(card.rarity)}">${this._esc(card.rarity)}</div>`);
    return parts.join('');
  }

  renderCard(card) {
    const div = document.createElement('div');
    div.className = this.cardClass(card);
    div.dataset.cardId = card.id;
    div.style.borderLeftColor = `var(--faction-${card.faction})`;
    div.innerHTML = this.cardMarkup(card);
    const art = this._artElement(card);
    if (art) div.insertBefore(art, div.firstChild);
    return div;
  }

  // 手牌态：card 为完整卡定义（可含 BattleScreen 覆写的有效 cost）。
  // playable=false → .card-unplayable 灰化不可出。
  renderHandCard(card, { playable = true } = {}) {
    const div = document.createElement('div');
    let cls = this.cardClass(card) + ' hand-card';
    if (!playable) cls += ' card-unplayable';
    div.className = cls;
    div.dataset.cardId = card.id;
    div.style.borderLeftColor = `var(--faction-${card.faction})`;
    div.innerHTML = this.cardMarkup(card);
    const art = this._artElement(card);
    if (art) div.insertBefore(art, div.firstChild);
    return div;
  }

  // 场上随从态：minion 为引擎活体（id/cardId/attack/health/keywords/frozen），
  // def 为对应卡定义（提供 name/faction/type，minion 本身不含）。
  // canAttack → 辉光；selected → 高亮；frozen → 冻结态。
  renderBoardMinion(minion, def, { canAttack = false, selected = false } = {}) {
    const faction = (def && def.faction) || minion.faction || 'neutral';
    const div = document.createElement('div');
    let cls = `board-minion faction-${faction}`;
    if (canAttack) cls += ' can-attack';
    if (selected) cls += ' selected';
    if (minion.frozen) cls += ' frozen';
    div.className = cls;
    div.dataset.minionId = minion.id;
    if (minion.cardId) div.dataset.cardId = minion.cardId;
    if (Array.isArray(minion.keywords) && minion.keywords.length) div.dataset.keywords = minion.keywords.join(' ');
    div.style.borderColor = `var(--faction-${faction})`;

    const art = this._artElement({ id: minion.cardId || (def && def.id), name: def && def.name, faction, type: def && def.type });
    if (art) div.appendChild(art);

    const parts = [];
    if (def && def.name) parts.push(`<div class="minion-name">${this._esc(def.name)}</div>`);
    const stats = [];
    if (minion.attack != null) stats.push(`<span class="minion-attack">${this._esc(minion.attack)}</span>`);
    if (minion.health != null) stats.push(`<span class="minion-health">${this._esc(minion.health)}</span>`);
    if (stats.length) parts.push(`<div class="minion-stats">${stats.join('')}</div>`);
    const body = document.createElement('div');
    body.className = 'minion-body';
    body.innerHTML = parts.join('');
    div.appendChild(body);
    return div;
  }
}

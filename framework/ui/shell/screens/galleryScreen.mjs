// framework/ui/shell/screens/galleryScreen.mjs — 数据驱动图鉴屏。卡池由 app 注入，标签走 theme.gallery。
import { CardRenderer } from '../cardRenderer.mjs';

export const COST_BUCKETS = [
  { id: 'all', label: '全部' },
  { id: '0-2', label: '⚡0-2' },
  { id: '3-4', label: '⚡3-4' },
  { id: '5-6', label: '⚡5-6' },
  { id: '7+', label: '⚡7+' },
];

export function matchCost(cost, filter) {
  if (filter === 'all') return true;
  if (filter === '0-2') return cost <= 2;
  if (filter === '3-4') return cost >= 3 && cost <= 4;
  if (filter === '5-6') return cost >= 5 && cost <= 6;
  if (filter === '7+') return cost >= 7;
  return true;
}

export function computeFactionFacet(cards, theme) {
  const labels = (theme.gallery && theme.gallery.factionLabels) || {};
  const seen = [];
  for (const c of cards) if (!seen.includes(c.faction)) seen.push(c.faction);
  const items = seen.map((f) => ({ id: f, label: labels[f] || f }));
  return [{ id: 'all', label: '全部' }, ...items];
}

export function computeRarityFacet(cards, theme) {
  const rarities = (theme.gallery && theme.gallery.rarities) || [];
  const hasRarity = cards.some((c) => c.rarity != null);
  if (!rarities.length || !hasRarity) return null; // 整行不渲染
  return [{ id: 'all', label: '全部' }, ...rarities];
}

export function applyFilters(cards, filter) {
  return cards.filter((c) => {
    if (filter.faction !== 'all' && c.faction !== filter.faction) return false;
    if (filter.rarity !== 'all' && c.rarity !== filter.rarity) return false;
    if (!matchCost(c.cost, filter.cost)) return false;
    return true;
  });
}

export class GalleryScreen {
  constructor(app, cards, theme) {
    this.app = app;
    this.cards = cards || [];
    this.theme = theme || {};
    this.renderer = new CardRenderer({ artBasePath: theme.gallery?.artBasePath, artEnabled: theme.gallery?.artEnabled });
    this.filter = { faction: 'all', rarity: 'all', cost: 'all' };
    this.container = null;
  }

  mount(container) {
    this.container = container;
    const title = (this.theme.gallery && this.theme.gallery.title) || '';
    const factionFacet = computeFactionFacet(this.cards, this.theme);
    const rarityFacet = computeRarityFacet(this.cards, this.theme);
    const row = (facet, items) =>
      `<div class="gallery-filters" data-facet="${facet}">` +
      items.map((it, i) => `<button class="filter-btn ${i === 0 ? 'active' : ''}" data-value="${it.id}">${it.label}</button>`).join('') +
      `</div>`;
    container.innerHTML = `
      <div class="screen gallery-screen">
        <div class="gallery-header"><h2>${title}</h2></div>
        ${row('faction', factionFacet)}
        ${rarityFacet ? row('rarity', rarityFacet) : ''}
        ${row('cost', COST_BUCKETS)}
        <div class="gallery-grid"></div>
      </div>`;
    container.querySelectorAll('.gallery-filters').forEach((rowEl) => {
      const facet = rowEl.dataset.facet;
      rowEl.querySelectorAll('.filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.filter[facet] = btn.dataset.value;
          rowEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this._renderGrid();
        });
      });
    });
    this._renderGrid();
  }

  _renderGrid() {
    const grid = this.container.querySelector('.gallery-grid');
    if (!grid) return;
    grid.innerHTML = '';
    for (const card of applyFilters(this.cards, this.filter)) {
      const el = this.renderer.renderCard(card);
      el.addEventListener('click', () => this._showDetail(card));
      grid.appendChild(el);
    }
  }

  _showDetail(card) {
    const modal = document.createElement('div');
    modal.className = 'card-detail-modal';
    const close = document.createElement('button');
    close.className = 'card-detail-close';
    close.textContent = '✕';
    close.addEventListener('click', () => modal.remove());
    modal.appendChild(this.renderer.renderCard(card));
    modal.appendChild(close);
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    this.container.appendChild(modal); // 挂屏内，unmount 随 innerHTML 清空自动销毁
  }

  unmount() { this.container = null; }
}

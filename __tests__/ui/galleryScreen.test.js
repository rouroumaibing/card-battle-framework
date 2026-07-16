// __tests__/ui/galleryScreen.test.js — 测纯 facet/筛选逻辑（无 jsdom）。DOM mount 由浏览器冒烟覆盖。
const MOD = '../../framework/ui/shell/screens/galleryScreen.mjs';

const CF_THEME = { gallery: { title: '卡牌图鉴', factionLabels: { coalition: '同盟', crimson: '赤潮', psion: '灵能', neutral: '中立' }, rarities: [{ id: 'common', label: '普通' }, { id: 'rare', label: '稀有' }] } };
const CF_CARDS = [ { id: 'a', faction: 'coalition', cost: 1, rarity: 'common' }, { id: 'b', faction: 'crimson', cost: 5, rarity: 'rare' } ];
const NO_RARITY_CARDS = [ { id: 'x', faction: 'warrior', cost: 2 }, { id: 'y', faction: 'warrior', cost: 8 } ];

describe('gallery facets & filters', () => {
  let M;
  beforeEach(async () => { M = await import(MOD); });

  test('faction facet derived from pool with theme labels + leading 全部', () => {
    const f = M.computeFactionFacet(CF_CARDS, CF_THEME);
    expect(f[0]).toEqual({ id: 'all', label: '全部' });
    expect(f.map((x) => x.id)).toEqual(['all', 'coalition', 'crimson']);
    expect(f[1].label).toBe('同盟');
  });

  test('faction label falls back to key when missing', () => {
    const f = M.computeFactionFacet([{ id: 'z', faction: 'unknown', cost: 1 }], CF_THEME);
    expect(f[1]).toEqual({ id: 'unknown', label: 'unknown' });
  });

  test('rarity facet present for crimsonfront', () => {
    const r = M.computeRarityFacet(CF_CARDS, CF_THEME);
    expect(r).not.toBeNull();
    expect(r[0].id).toBe('all');
    expect(r.map((x) => x.id)).toEqual(['all', 'common', 'rare']);
  });

  test('rarity facet null when theme has rarities but pool lacks rarity', () => {
    expect(M.computeRarityFacet(NO_RARITY_CARDS, CF_THEME)).toBeNull();
  });

  test('matchCost buckets incl. boundaries', () => {
    expect(M.matchCost(2, '0-2')).toBe(true);
    expect(M.matchCost(3, '0-2')).toBe(false);
    expect(M.matchCost(4, '3-4')).toBe(true);
    expect(M.matchCost(6, '5-6')).toBe(true);
    expect(M.matchCost(7, '5-6')).toBe(false);
    expect(M.matchCost(8, '7+')).toBe(true);
    expect(M.matchCost(1, 'all')).toBe(true);
  });

  test('applyFilters by faction', () => {
    const out = M.applyFilters(CF_CARDS, { faction: 'coalition', rarity: 'all', cost: 'all' });
    expect(out.map((c) => c.id)).toEqual(['a']);
  });

  test('applyFilters by rarity + cost', () => {
    const out = M.applyFilters(CF_CARDS, { faction: 'all', rarity: 'rare', cost: '5-6' });
    expect(out.map((c) => c.id)).toEqual(['b']);
  });
});

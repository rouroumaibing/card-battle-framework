// __tests__/ui/cardRenderer.test.js — cardMarkup 只渲染实际存在的字段（无 jsdom，测纯字符串）。
const RENDERER = '../../framework/ui/shell/cardRenderer.mjs';

const CF_MINION = { id: 'rifleman', name: '步枪兵', faction: 'coalition', type: 'minion', cost: 1, attack: 1, health: 2, tags: ['infantry'], techLevel: 1, rarity: 'common', text: '战吼：获得+1攻击力' };
const DB_MINION = { id: 'ki_fighter', name: '气功斗士', faction: 'warrior', type: 'minion', cost: 2, attack: 2, health: 2, tags: ['infantry'], text: '战吼：对敌方基地造成 1 点伤害。' };
const DB_SPELL = { id: 'ki_blast', name: '气功波', faction: 'warrior', type: 'spell', cost: 1, tags: [], text: '对敌方基地造成 2 点伤害。' };

describe('CardRenderer.cardMarkup', () => {
  let r;
  beforeEach(async () => { const { CardRenderer } = await import(RENDERER); r = new CardRenderer(); });

  test('renders rarity when present', () => {
    expect(r.cardMarkup(CF_MINION)).toContain('rarity-common');
  });
  test('renders techLevel when present', () => {
    expect(r.cardMarkup(CF_MINION)).toContain('T1');
  });
  test('omits rarity block when absent', () => {
    expect(r.cardMarkup(DB_MINION)).not.toContain('card-rarity');
  });
  test('never emits Tundefined when techLevel absent', () => {
    expect(r.cardMarkup(DB_MINION)).not.toContain('Tundefined');
  });
  test('omits attack/health for spell', () => {
    const m = r.cardMarkup(DB_SPELL);
    expect(m).not.toContain('card-attack');
    expect(m).not.toContain('card-health');
  });
  test('renders attack and health for minion', () => {
    const m = r.cardMarkup(CF_MINION);
    expect(m).toContain('card-attack');
    expect(m).toContain('card-health');
  });
  test('cardClass reflects faction and rarity', () => {
    expect(r.cardClass(DB_MINION)).toContain('faction-warrior');
    expect(r.cardClass(CF_MINION)).toContain('rarity-common');
  });
  test('renders attack of 0 (guards against truthy check regression)', () => {
    const m = r.cardMarkup({ ...CF_MINION, attack: 0 });
    expect(m).toContain('card-attack');
    expect(m).toContain('>0<');
  });
  test('escapes HTML in name and text', () => {
    const m = r.cardMarkup({ ...DB_MINION, name: '<b>x</b>', text: '<i>y</i>' });
    expect(m).not.toContain('<b>');
    expect(m).not.toContain('<i>');
    expect(m).toContain('&lt;b&gt;');
  });
});

// __tests__/ui/deckRules.test.js — 谓词匹配 + validate/canAdd/manaCurve；动态发现所有游戏跑规则测试。
const { discoverGames } = require('../helpers/discoverGames');
const MOD = '../../framework/ui/shell/deckRules.mjs';

const GAMES = discoverGames();

function indexOf(cards) { return new Map(cards.map((c) => [c.id, c])); }

describe('cardMatches', () => {
  test('field/eq', async () => {
    const { cardMatches } = await import(MOD);
    expect(cardMatches({ type: 'building' }, { field: 'type', eq: 'building' })).toBe(true);
    expect(cardMatches({ type: 'minion' }, { field: 'type', eq: 'building' })).toBe(false);
  });
  test('all（超武谓词 spell && legendary）', async () => {
    const { cardMatches } = await import(MOD);
    const m = { all: [{ field: 'type', eq: 'spell' }, { field: 'rarity', eq: 'legendary' }] };
    expect(cardMatches({ type: 'spell', rarity: 'legendary' }, m)).toBe(true);
    expect(cardMatches({ type: 'spell', rarity: 'epic' }, m)).toBe(false);
  });
  test('any', async () => {
    const { cardMatches } = await import(MOD);
    const m = { any: [{ field: 'type', eq: 'building' }, { field: 'superweapon', eq: true }] };
    expect(cardMatches({ superweapon: true }, m)).toBe(true);
    expect(cardMatches({ type: 'minion' }, m)).toBe(false);
  });
});

describe.each(GAMES)('createDeckRules — %s', (gameId) => {
  let rules;
  beforeAll(async () => {
    const theme = (await import(`../../card-games/${gameId}/config/theme.mjs`)).default;
    rules = theme.deck.rules;
  });

  const cards = [
    { id: 'm', name: '兵', type: 'minion' },
    { id: 'b', name: '楼', type: 'building' },
    { id: 'sw', name: '核弹', type: 'spell', rarity: 'legendary' },
    { id: 's', name: '术', type: 'spell', rarity: 'common' },
  ];
  const idx = indexOf(cards);
  const hasGroup = (key) => rules && rules.groups && rules.groups.some((g) => g.key === key);

  test('validate 合法卡组返回 valid:true、errors 为空', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const pool = [];
    const half = Math.ceil(rules.size / 2);
    for (let i = 0; i < half; i++) pool.push({ id: `u${i}`, name: `单位${i}`, type: 'minion' });
    const legalIdx = indexOf(pool);
    const deck = [];
    for (let i = 0; i < half; i++) {
      deck.push(`u${i}`, `u${i}`);
    }
    // 截断到精确 size
    deck.length = rules.size;
    const res = r.validate(deck, legalIdx);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.counts.total).toBe(rules.size);
  });
  test('数量不足报错', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const res = r.validate(['m', 'm'], idx);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes(String(rules.size)))).toBe(true);
  });
  test('未知卡报错', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const res = r.validate(['nope'], idx);
    expect(res.errors.some((e) => e.includes('未知'))).toBe(true);
  });
  test('canAdd：同名达 maxCopies 后不可加', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    expect(r.canAdd('m', ['m'], idx)).toBe(true);
    expect(r.canAdd('m', Array(rules.maxCopies).fill('m'), idx)).toBe(false);
  });
  test('canAdd：满 size 张不可加', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    expect(r.canAdd('m', Array(rules.size).fill('m'), idx)).toBe(false);
  });
  test('manaCurve 分桶长度 8，≥7 归索引 7', async () => {
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const costCards = indexOf([
      { id: 'c0', cost: 0 }, { id: 'c3', cost: 3 }, { id: 'c7', cost: 7 }, { id: 'c9', cost: 9 },
    ]);
    const curve = r.manaCurve(['c0', 'c3', 'c7', 'c9'], costCards);
    expect(curve).toHaveLength(8);
    expect(curve[0]).toBe(1);
    expect(curve[3]).toBe(1);
    expect(curve[7]).toBe(2); // cost 7 与 9 都归 7
  });

  // 以下为分组相关断言，仅当游戏规则含对应分组时运行
  test('validate 分组计数正确（superweapon / building）', async () => {
    if (!hasGroup('building') && !hasGroup('superweapon')) return; // 无分组则跳过
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const fill = rules.size - 4;
    const res = r.validate([...Array(1).fill('sw'), ...Array(3).fill('b'), ...Array(fill).fill('m')], idx);
    expect(res.counts.total).toBe(rules.size);
    if (hasGroup('superweapon')) expect(res.counts.groups.superweapon).toBe(1);
    if (hasGroup('building')) expect(res.counts.groups.building).toBe(3);
  });
  test('超武 >1 报错（谓词命中 legendary spell）', async () => {
    if (!hasGroup('superweapon')) return;
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const swGroup = rules.groups.find((g) => g.key === 'superweapon');
    const res = r.validate([...Array(2).fill('sw'), ...Array(rules.size - 2).fill('m')], idx);
    expect(res.counts.groups.superweapon).toBe(2);
    expect(res.errors.some((e) => e.includes(swGroup.label))).toBe(true);
  });
  test('普通 spell 不计为超武', async () => {
    if (!hasGroup('superweapon')) return;
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const res = r.validate([...Array(rules.size).fill('s')], idx);
    expect(res.counts.groups.superweapon).toBe(0);
  });
  test('canAdd：超武达上限后不可加', async () => {
    if (!hasGroup('superweapon')) return;
    const { createDeckRules } = await import(MOD);
    const r = createDeckRules(rules);
    const swGroup = rules.groups.find((g) => g.key === 'superweapon');
    expect(r.canAdd('sw', Array(swGroup.max).fill('sw'), idx)).toBe(false);
  });
});

// __tests__/ui/stores.test.js — store 工厂：ns 前缀隔离 + CRUD + 默认合并 + record 上限 + computeStats。
// Jest node 环境无 localStorage，用 Map 内存桩手工注入。
const { discoverGames } = require('../helpers/discoverGames');
const GAMES = discoverGames();
const FIRST_GAME = GAMES.length > 0 ? GAMES[0] : 'fallback';

function makeLocalStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _dump: () => m,
  };
}

const DECK = '../../framework/ui/shell/stores/deckStore.mjs';
const SETTINGS = '../../framework/ui/shell/stores/settingsStore.mjs';
const PROFILE = '../../framework/ui/shell/stores/profileStore.mjs';
const RECORD = '../../framework/ui/shell/stores/recordStore.mjs';

beforeEach(() => { global.localStorage = makeLocalStorage(); });
afterEach(() => { delete global.localStorage; });

describe('deckStore', () => {
  test('key 用 ns 前缀，两 ns 互不干扰', async () => {
    const { createDeckStore } = await import(DECK);
    const a = createDeckStore(FIRST_GAME);
    const b = createDeckStore('other');
    expect(a.KEY).toBe(`${FIRST_GAME}_decks`);
    expect(b.KEY).toBe('other_decks');
    a.saveDeck({ id: 'd1', name: 'A', cardIds: [] });
    expect(a.loadDecks()).toHaveLength(1);
    expect(b.loadDecks()).toHaveLength(0);
  });

  test('CRUD 往返', async () => {
    const { createDeckStore } = await import(DECK);
    const s = createDeckStore('ns');
    s.saveDeck({ id: 'd1', name: 'A', cardIds: ['x'] });
    s.saveDeck({ id: 'd2', name: 'B', cardIds: ['y'] });
    expect(s.loadDecks()).toHaveLength(2);
    s.saveDeck({ id: 'd1', name: 'A2', cardIds: ['z'] }); // 更新
    expect(s.getDeckById('d1').name).toBe('A2');
    s.deleteDeck('d2');
    expect(s.loadDecks()).toHaveLength(1);
    expect(s.getDeckById('d2')).toBeNull();
  });

  test('genDeckId 唯一且带前缀', async () => {
    const { createDeckStore } = await import(DECK);
    const s = createDeckStore('ns');
    const id = s.genDeckId();
    expect(id).toMatch(/^deck_/);
    expect(s.genDeckId()).not.toBe(s.genDeckId());
  });

  test('损坏数据不抛，返回空数组', async () => {
    const { createDeckStore } = await import(DECK);
    global.localStorage.setItem('ns_decks', '{bad json');
    const s = createDeckStore('ns');
    expect(s.loadDecks()).toEqual([]);
  });
});

describe('settingsStore', () => {
  test('默认合并：缺字段回落 DEFAULT', async () => {
    const { createSettingsStore, DEFAULT_SETTINGS } = await import(SETTINGS);
    const s = createSettingsStore('ns');
    expect(s.loadSettings()).toEqual(DEFAULT_SETTINGS);
    global.localStorage.setItem('ns_settings', JSON.stringify({ turnTimeout: 99 }));
    const loaded = s.loadSettings();
    expect(loaded.turnTimeout).toBe(99);
    expect(loaded.baseHealth).toBe(DEFAULT_SETTINGS.baseHealth);
  });

  test('保存往返', async () => {
    const { createSettingsStore } = await import(SETTINGS);
    const s = createSettingsStore('ns');
    s.saveSettings({ turnTimeout: 45, aiDifficulty: 'hard' });
    expect(s.loadSettings().turnTimeout).toBe(45);
    expect(s.loadSettings().aiDifficulty).toBe('hard');
  });
});

describe('profileStore', () => {
  test('默认用户名 + 保存往返', async () => {
    const { createProfileStore, DEFAULT_PROFILE } = await import(PROFILE);
    const s = createProfileStore('ns');
    expect(s.loadProfile()).toEqual(DEFAULT_PROFILE);
    s.saveProfile({ username: '阿尔法' });
    expect(s.loadProfile().username).toBe('阿尔法');
  });
});

describe('recordStore', () => {
  test('addRecord 上限 100，溢出 shift 最早', async () => {
    const { createRecordStore, MAX_RECORDS } = await import(RECORD);
    const s = createRecordStore('ns');
    for (let i = 0; i < 105; i++) s.addRecord({ result: 'win', seq: i });
    const recs = s.loadRecords();
    expect(recs).toHaveLength(MAX_RECORDS);
    expect(recs[0].seq).toBe(5); // 最早 5 个被 shift
    expect(recs[recs.length - 1].seq).toBe(104);
  });

  test('clearRecords 清空', async () => {
    const { createRecordStore } = await import(RECORD);
    const s = createRecordStore('ns');
    s.addRecord({ result: 'win' });
    s.clearRecords();
    expect(s.loadRecords()).toEqual([]);
  });

  test('computeStats 聚合 total/byDeck/byDifficulty', async () => {
    const { computeStats } = await import(RECORD);
    const stats = computeStats([
      { result: 'win', playerDeckName: '美国铁流', difficulty: 'medium' },
      { result: 'win', playerDeckName: '美国铁流', difficulty: 'hard' },
      { result: 'loss', playerDeckName: '苏俄钢潮', difficulty: 'medium' },
    ]);
    expect(stats.total.wins).toBe(2);
    expect(stats.total.losses).toBe(1);
    expect(stats.total.games).toBe(3);
    expect(stats.total.winRate).toBe(67); // round(2/3*100)
    expect(stats.byDeck[0].name).toBe('美国铁流'); // wins 降序
    expect(stats.byDeck[0].wins).toBe(2);
    expect(stats.byDifficulty.length).toBe(2);
  });

  test('computeStats 空输入不抛', async () => {
    const { computeStats } = await import(RECORD);
    const stats = computeStats([]);
    expect(stats.total.games).toBe(0);
    expect(stats.total.winRate).toBe(0);
    expect(stats.byDeck).toEqual([]);
  });
});

describe('node 无 localStorage guard 分支', () => {
  test('无 localStorage 时各 store 回落默认值不抛', async () => {
    const { createDeckStore } = await import(DECK);
    const { createSettingsStore, DEFAULT_SETTINGS } = await import(SETTINGS);
    const { createProfileStore, DEFAULT_PROFILE } = await import(PROFILE);
    const { createRecordStore } = await import(RECORD);
    delete global.localStorage;
    expect(createDeckStore('ns').loadDecks()).toEqual([]);
    expect(createSettingsStore('ns').loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(createProfileStore('ns').loadProfile()).toEqual(DEFAULT_PROFILE);
    expect(createRecordStore('ns').loadRecords()).toEqual([]);
  });
});

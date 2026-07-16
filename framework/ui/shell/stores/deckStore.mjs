// framework/ui/shell/stores/deckStore.mjs — 用户卡组 CRUD。ns 前缀隔离；不 import 配置层。
// 预设由屏幕注入解析，本 store 只管用户卡组（getDeckById 只查用户卡组）。
export function createDeckStore(ns) {
  const KEY = `${ns}_decks`;
  function loadDecks() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter((d) => d && typeof d.id === 'string' && Array.isArray(d.cardIds));
    } catch (e) { return []; }
  }
  function _persist(decks) {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(KEY, JSON.stringify(decks)); } catch (e) {}
  }
  function saveDeck(deck) {
    const decks = loadDecks();
    const idx = decks.findIndex((d) => d.id === deck.id);
    if (idx >= 0) decks[idx] = deck; else decks.push(deck);
    _persist(decks);
    return decks;
  }
  function deleteDeck(id) {
    const decks = loadDecks().filter((d) => d.id !== id);
    _persist(decks);
    return decks;
  }
  function getDeckById(id) { return loadDecks().find((d) => d.id === id) || null; }
  function genDeckId() { return `deck_${Date.now()}_${Math.floor(Math.random() * 100000)}`; }
  return { loadDecks, saveDeck, deleteDeck, getDeckById, genDeckId, KEY };
}

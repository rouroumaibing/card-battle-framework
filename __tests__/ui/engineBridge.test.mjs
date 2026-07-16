import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { EngineBridge } from '../../framework/ui/shell/engineBridge.mjs';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function makeRuntimePack(game) {
  // card-games/<game>/config/index.js (CJS) 导出 { meta, cards, rules, registerEffects }
  const idx = require(join(root, 'card-games', game, 'config', 'index.js'));
  return {
    meta: idx.meta,
    cards: idx.cards,
    rules: idx.rules,
    registerEffects: idx.registerEffects,
  };
}

// settingsStore 桩：只需 loadSettings()
const settingsStub = {
  loadSettings: () => ({
    baseHealth: 20,
    startPower: 1,
    maxPower: 10,
    maxTurns: 50,
    startHandSize: 3,
  }),
};

test('startGame 起局后 state 双方就绪且未分胜负', () => {
  const pack = makeRuntimePack('crimsonfront');
  const bridge = new EngineBridge(pack, settingsStub);

  // deck 元素必须是 {id, cardId} 对象（引擎发牌/出牌读 cardId），用 buildDeckFromCardIds 生成。
  // 两名玩家各自独立 build，避免共享数组引用被 shuffle/splice 相互污染。
  const cardIds = pack.cards.allCards.slice(0, 30).map((c) => c.id);
  const deck1 = pack.cards.buildDeckFromCardIds(cardIds);
  const deck2 = pack.cards.buildDeckFromCardIds(cardIds);

  const state = bridge.startGame({
    seed: 42,
    player1: { deck: deck1 },
    player2: { deck: deck2 },
  });

  // 核心：state 双方就绪
  expect(state).toBeTruthy();
  expect(state.players).toHaveLength(2);
  expect(state.players[0].hand.length).toBeGreaterThan(0);
  expect(state.players[1].hand.length).toBeGreaterThan(0);

  // 经两次 MULLIGAN 后应离开 'MULLIGAN' 进入 'MAIN'
  expect(state.phase).toBe('MAIN');

  // 起局未分胜负：checkWinner 值域 0 | 1 | 'draw' | null，未决为 null。
  // 判「是否分出胜负」用 !== null，禁止 !winner（座位 0 获胜是 falsy 的 0）。
  expect(bridge.checkWinner()).toBe(null);
});

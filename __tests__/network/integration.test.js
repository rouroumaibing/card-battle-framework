// __tests__/network/integration.test.js — 端到端集成：wsServer + 真实引擎 + 聊天/断线重连
const { createRoomService } = require('../../framework/network/wsServer');
const engine = require('../../framework/engine/gameEngine');
const { EffectRegistry } = require('../../framework/engine/effects');
const cards = require('../../card-games/crimsonfront/config/cards');
const rules = require('../../card-games/crimsonfront/config/rules');
const { registerAllEffects } = require('../../card-games/crimsonfront/config/effects');

// 构建真实引擎 pack（rules + 已注册 effects + getCardById）。
const registry = new EffectRegistry();
registerAllEffects(registry);
const pack = { rules, registry, getCardById: cards.getCardById };

// enginePack 注入 wsServer：server 的 _startGame 已用 buildDeck 构建 deck 数组，
// 故 createGame 直接以真实 createGame(pack, config) 签名转发（config.playerX.deck 已是数组）。
const enginePack = {
  createGame: (config) => engine.createGame(pack, config),
  processCommand: engine.processCommand,
  checkWinner: engine.checkWinner,
  buildDeck: cards.buildDeckFromCardIds,
  graceMs: 1000,
};

function makeWs() {
  const ws = { sent: [], gameId: null, seat: null, send: (d) => ws.sent.push(d), on: () => {} };
  return ws;
}

function parseSent(ws, type) {
  return ws.sent.map((s) => JSON.parse(s)).find((m) => m.type === type);
}

describe('integration: online battle + chat', () => {
  const deck = { cardIds: ['rifleman', 'rifleman', 'conscript', 'conscript'], name: 'test' };

  it('full flow: match -> chat -> concede -> end', () => {
    const svc = createRoomService(enginePack);
    const ws1 = makeWs();
    const ws2 = makeWs();

    // 撮合
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck }));

    const start1 = parseSent(ws1, 'game_start');
    const start2 = parseSent(ws2, 'game_start');
    expect(start1).toBeDefined();
    expect(start2).toBeDefined();
    expect(start1.player).toBe(0);
    expect(start2.player).toBe(1);
    expect(start1.state.players.length).toBe(2);
    expect(start1.gameId).toBe(start2.gameId);

    // 聊天：ws1 发送 → 自己收到 me，对手收到 opponent
    ws1.sent = [];
    ws2.sent = [];
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: 'good luck', scope: 'battle' }));
    const chat1 = parseSent(ws1, 'chat_message');
    const chat2 = parseSent(ws2, 'chat_message');
    expect(chat1.from).toBe('me');
    expect(chat2.from).toBe('opponent');
    expect(chat1.text).toBe('good luck');
    expect(chat1.scope).toBe('battle');

    // 投降：ws1(seat 0) 认输 → 服务器广播绝对胜者 seat 1（视角镜像在客户端完成）
    ws1.sent = [];
    ws2.sent = [];
    svc.handleMessage(ws1, JSON.stringify({ type: 'concede' }));
    const end1 = parseSent(ws1, 'game_end');
    const end2 = parseSent(ws2, 'game_end');
    expect(end1).toBeDefined();
    expect(end2).toBeDefined();
    expect(end1.winner).toBe(1);
    expect(end2.winner).toBe(1);
  });

  it('chat rate limit blocks after max in window', () => {
    const svc = createRoomService({ ...enginePack, chatRateLimit: { window: 3000, max: 2 } });
    const ws1 = makeWs();
    const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck }));

    ws2.sent = [];
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: 'm1', scope: 'battle' }));
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: 'm2', scope: 'battle' }));
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: 'm3', scope: 'battle' }));
    const received = ws2.sent.map((s) => JSON.parse(s)).filter((m) => m.type === 'chat_message');
    expect(received.length).toBe(2);
    expect(received.map((m) => m.text)).toEqual(['m1', 'm2']);
  });

  it('reconnect restores game state', () => {
    const svc = createRoomService(enginePack);
    const ws1 = makeWs();
    const ws2 = makeWs();

    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck }));

    const start2 = parseSent(ws2, 'game_start');
    const gameId = start2.gameId;
    const token = start2.token;

    // 模拟断线
    ws1.sent = [];
    svc.handleClose(ws2);
    const discMsg = parseSent(ws1, 'opponent_disconnected');
    expect(discMsg).toBeDefined();

    // 用新 ws 重连
    const ws2b = makeWs();
    ws1.sent = [];
    svc.handleMessage(ws2b, JSON.stringify({ type: 'reconnect', gameId, token }));
    const reconnectOk = parseSent(ws2b, 'reconnect_ok');
    expect(reconnectOk).toBeDefined();
    expect(reconnectOk.player).toBe(1);
    expect(reconnectOk.state.players.length).toBe(2);

    const reconnectedMsg = parseSent(ws1, 'opponent_reconnected');
    expect(reconnectedMsg).toBeDefined();
  });

  it('grace timeout ends game as draw', () => {
    jest.useFakeTimers();
    const svc = createRoomService(enginePack);
    const ws1 = makeWs();
    const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck }));

    ws1.sent = [];
    svc.handleClose(ws2);
    // 宽限期（graceMs=1000）到期 → 广播 opponent_left + game_end(draw)
    jest.advanceTimersByTime(1000);
    const left = parseSent(ws1, 'opponent_left');
    const end = parseSent(ws1, 'game_end');
    expect(left).toBeDefined();
    expect(end).toBeDefined();
    expect(end.winner).toBe('draw');
    jest.useRealTimers();
  });
});

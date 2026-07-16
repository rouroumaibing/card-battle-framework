const { createRoomService } = require('../../framework/network/wsServer');

const mockEngine = {
  createGame: ({ seed, player1, player2 }) => ({
    players: [
      { hand: [], field: [], baseHealth: 30, power: 1, maxPower: 10, deck: player1.deck },
      { hand: [], field: [], baseHealth: 30, power: 1, maxPower: 10, deck: player2.deck },
    ],
    currentPlayer: 0, turn: 1, phase: 'MAIN', winner: null, rng: { seed, state: seed },
  }),
  processCommand: (state) => state,
  checkWinner: (state) => state.winner,
  buildDeck: (cardIds) => cardIds.map((id, i) => ({ id: `d${i}`, cardId: id })),
  graceMs: 100,
};

function makeWs() {
  const ws = { sent: [], gameId: null, seat: null, send: (d) => ws.sent.push(d), on: () => {} };
  return ws;
}

describe('wsServer createRoomService', () => {
  it('queues and starts game when 2 join', () => {
    const svc = createRoomService(mockEngine);
    const ws1 = makeWs(); const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck: { cardIds: ['a'] } }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck: { cardIds: ['b'] } }));
    const start1 = ws1.sent.find(s => JSON.parse(s).type === 'game_start');
    const start2 = ws2.sent.find(s => JSON.parse(s).type === 'game_start');
    expect(start1).toBeDefined();
    expect(start2).toBeDefined();
    expect(JSON.parse(start1).player).toBe(0);
    expect(JSON.parse(start2).player).toBe(1);
  });

  it('creates and joins room', () => {
    const svc = createRoomService(mockEngine);
    const ws1 = makeWs(); const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'create_room', deck: { cardIds: ['a'] } }));
    const created = ws1.sent.find(s => JSON.parse(s).type === 'room_created');
    const roomId = JSON.parse(created).roomId;
    svc.handleMessage(ws2, JSON.stringify({ type: 'join_room', roomId, deck: { cardIds: ['b'] } }));
    const start2 = ws2.sent.find(s => JSON.parse(s).type === 'game_start');
    expect(start2).toBeDefined();
  });

  it('chat broadcasts with perspective', () => {
    const svc = createRoomService(mockEngine);
    const ws1 = makeWs(); const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck: { cardIds: ['a'] } }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck: { cardIds: ['b'] } }));
    ws1.sent = []; ws2.sent = [];
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: 'hi', scope: 'battle' }));
    const myMsg = ws1.sent.find(s => JSON.parse(s).type === 'chat_message');
    const oppMsg = ws2.sent.find(s => JSON.parse(s).type === 'chat_message');
    expect(JSON.parse(myMsg).from).toBe('me');
    expect(JSON.parse(oppMsg).from).toBe('opponent');
    expect(JSON.parse(oppMsg).text).toBe('hi');
  });

  it('chat rate limiting', () => {
    const svc = createRoomService({ ...mockEngine, chatRateLimit: { window: 10000, max: 2 } });
    const ws1 = makeWs(); const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck: { cardIds: ['a'] } }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck: { cardIds: ['b'] } }));
    ws1.sent = []; ws2.sent = [];
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: '1', scope: 'battle' }));
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: '2', scope: 'battle' }));
    svc.handleMessage(ws1, JSON.stringify({ type: 'chat', text: '3', scope: 'battle' }));
    const chats = ws2.sent.filter(s => JSON.parse(s).type === 'chat_message');
    expect(chats.length).toBe(2);
  });

  it('disconnect starts grace timer, timeout = draw', (done) => {
    const svc = createRoomService({ ...mockEngine, graceMs: 50 });
    const ws1 = makeWs(); const ws2 = makeWs();
    svc.handleMessage(ws1, JSON.stringify({ type: 'join', deck: { cardIds: ['a'] } }));
    svc.handleMessage(ws2, JSON.stringify({ type: 'join', deck: { cardIds: ['b'] } }));
    ws1.sent = [];
    svc.handleClose(ws2);
    const discMsg = ws1.sent.find(s => JSON.parse(s).type === 'opponent_disconnected');
    expect(discMsg).toBeDefined();
    setTimeout(() => {
      const leftMsg = ws1.sent.find(s => JSON.parse(s).type === 'opponent_left');
      const endMsg = ws1.sent.find(s => JSON.parse(s).type === 'game_end');
      expect(leftMsg).toBeDefined();
      expect(JSON.parse(endMsg).winner).toBe('draw');
      done();
    }, 100);
  });
});

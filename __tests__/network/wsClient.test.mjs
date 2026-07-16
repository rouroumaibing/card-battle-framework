import { WSClient } from '../../framework/network/wsClient.mjs';

// Mock WebSocket for test environment
class MockWS {
  constructor() {
    this.sent = [];
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
  }
  send(data) { this.sent.push(data); }
  close() { this.onclose && this.onclose(); }
  _simulateOpen() { this.onopen && this.onopen(); }
  _simulateMessage(data) { this.onmessage && this.onmessage({ data: JSON.stringify(data) }); }
  _simulateClose() { this.onclose && this.onclose(); }
}

describe('wsClient', () => {
  let originalWS;
  beforeEach(() => { originalWS = global.WebSocket; });
  afterEach(() => { global.WebSocket = originalWS; });

  function makeClient() {
    const mock = new MockWS();
    global.WebSocket = function() { return mock; };
    const client = new WSClient('ws://test');
    return { client, mock };
  }

  it('dispatches _open on open', () => {
    const { client, mock } = makeClient();
    let opened = false;
    client.on('_open', () => { opened = true; });
    mock._simulateOpen();
    expect(opened).toBe(true);
  });

  it('joinMatch sends correct JSON', () => {
    const { client, mock } = makeClient();
    client.joinMatch({ cardIds: ['a', 'b'] });
    expect(JSON.parse(mock.sent[0])).toEqual({ type: 'join', deck: { cardIds: ['a', 'b'] } });
  });

  it('sendChat sends correct JSON', () => {
    const { client, mock } = makeClient();
    client.sendChat('hello', 'battle');
    expect(JSON.parse(mock.sent[0])).toEqual({ type: 'chat', text: 'hello', scope: 'battle' });
  });

  it('send sends command type', () => {
    const { client, mock } = makeClient();
    client.send({ type: 'PLAY_CARD', cardIndex: 0 });
    expect(JSON.parse(mock.sent[0])).toEqual({ type: 'command', command: { type: 'PLAY_CARD', cardIndex: 0 } });
  });

  it('dispatches server messages by type', () => {
    const { client, mock } = makeClient();
    let received = null;
    client.on('game_start', (msg) => { received = msg; });
    mock._simulateMessage({ type: 'game_start', player: 0, state: {} });
    expect(received).toEqual({ type: 'game_start', player: 0, state: {} });
  });
});

import { NetManager } from '../../framework/network/netManager.mjs';

class MockWS {
  constructor(url) { this.url = url; this.sent = []; }
  send(data) { this.sent.push(data); }
  close() {}
}

describe('netManager', () => {
  let origWS;
  beforeEach(() => {
    origWS = global.WebSocket;
    global.WebSocket = function(url) { return new MockWS(url); };
  });
  afterEach(() => { global.WebSocket = origWS; });

  it('uses configurable serverUrl', () => {
    const net = new NetManager({ serverUrl: 'ws://test:1234', ns: 'test' });
    net.ensureConnection();
    expect(net.client.ws.url).toBe('ws://test:1234');
  });

  it('RECONNECT_KEY is ns-derived', () => {
    const net = new NetManager({ ns: 'mygame' });
    expect(net.RECONNECT_KEY).toBe('mygame_reconnect');
  });

  it('RECONNECT_WINDOW_MS is 170000', () => {
    const net = new NetManager({});
    expect(net.RECONNECT_WINDOW_MS).toBe(170000);
  });

  it('RECONNECT_BACKOFF has 5 entries', () => {
    const net = new NetManager({});
    expect(net.RECONNECT_BACKOFF).toEqual([500, 1000, 2000, 4000, 8000]);
  });

  it('joinQuickMatch sends join', () => {
    const net = new NetManager({});
    net.joinQuickMatch({ cardIds: ['a'] });
    expect(JSON.parse(net.client.ws.sent[0])).toEqual({ type: 'join', deck: { cardIds: ['a'] } });
  });

  it('sendChat delegates to client', () => {
    const net = new NetManager({});
    net.ensureConnection();
    net.sendChat('hello', 'battle');
    const chatSent = net.client.ws.sent.map(s => JSON.parse(s)).find(s => s.type === 'chat');
    expect(chatSent).toEqual({ type: 'chat', text: 'hello', scope: 'battle' });
  });

  it('chat_message adds to chatStore', () => {
    const net = new NetManager({});
    net.ensureConnection();
    net.client.ws.onmessage({ data: JSON.stringify({ type: 'chat_message', from: 'opponent', text: 'hi', scope: 'battle', ts: 1 }) });
    const msgs = net.chatStore.get();
    expect(msgs.some(m => m.text === 'hi' && m.from === 'opponent')).toBe(true);
  });
});

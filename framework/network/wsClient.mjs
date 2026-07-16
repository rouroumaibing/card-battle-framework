// framework/network/wsClient.mjs
export class WSClient {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.callbacks = {};
    this.ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    this.ws.onopen = () => this.onMessage({ type: '_open' });
    this.ws.onerror = () => this.onMessage({ type: '_error' });
    this.ws.onclose = () => this.onMessage({ type: '_close' });
  }

  on(event, callback) {
    this.callbacks[event] = callback;
  }

  send(command) {
    this.ws.send(JSON.stringify({ type: 'command', command }));
  }

  joinMatch(deck) {
    this.ws.send(JSON.stringify({ type: 'join', deck }));
  }

  createRoom(deck) {
    this.ws.send(JSON.stringify({ type: 'create_room', deck }));
  }

  joinRoom(roomId, deck) {
    this.ws.send(JSON.stringify({ type: 'join_room', roomId, deck }));
  }

  cancel() {
    this.ws.send(JSON.stringify({ type: 'cancel' }));
  }

  reconnect(gameId, token) {
    this.ws.send(JSON.stringify({ type: 'reconnect', gameId, token }));
  }

  sendConcede() {
    this.ws.send(JSON.stringify({ type: 'concede' }));
  }

  sendChat(text, scope) {
    this.ws.send(JSON.stringify({ type: 'chat', text, scope }));
  }

  onMessage(msg) {
    if (this.callbacks[msg.type]) {
      this.callbacks[msg.type](msg);
    }
  }

  close() {
    this.ws.close();
  }
}

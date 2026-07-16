// framework/network/wsServer.js
const crypto = require('crypto');

function genToken() {
  try { return crypto.randomBytes(16).toString('hex'); }
  catch (e) { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
}

function createRoomService(options = {}) {
  const {
    createGame,
    processCommand,
    checkWinner,
    buildDeck,
    graceMs = 180000,
    chatRateLimit = { window: 3000, max: 5 },
    chatMaxLen = 200,
  } = options;

  const queue = [];
  const rooms = new Map();
  const games = new Map();
  let gameSeq = 0;

  function generateRoomId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let id;
    do {
      id = '';
      for (let i = 0; i < 4; i++) id += chars[Math.floor(Math.random() * chars.length)];
    } while (rooms.has(id));
    return id;
  }

  function removeFromQueue(ws) {
    const idx = queue.findIndex(q => q.ws === ws);
    if (idx !== -1) queue.splice(idx, 1);
  }

  function findRoomByWs(ws) {
    for (const [id, room] of rooms) {
      if (room.host.ws === ws || (room.guest && room.guest.ws === ws)) return { id, room };
    }
    return null;
  }

  function handleMessage(ws, rawData) {
    let msg;
    try { msg = JSON.parse(rawData); } catch (e) { return; }
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case 'join': handleJoin(ws, msg.deck); break;
      case 'create_room': handleCreateRoom(ws, msg.deck); break;
      case 'join_room': handleJoinRoom(ws, msg.roomId, msg.deck); break;
      case 'command': handleCommand(ws, msg.command); break;
      case 'chat': handleChat(ws, msg.text, msg.scope); break;
      case 'reconnect': handleReconnect(ws, msg.gameId, msg.token); break;
      case 'cancel': handleCancel(ws); break;
      case 'concede': handleConcede(ws); break;
    }
  }

  function handleJoin(ws, deck) {
    removeFromQueue(ws);
    queue.push({ ws, deck });
    ws.send(JSON.stringify({ type: 'waiting' }));
    if (queue.length >= 2) {
      const p1 = queue.shift();
      const p2 = queue.shift();
      _startGame(p1, p2);
    }
  }

  function handleCreateRoom(ws, deck) {
    removeFromQueue(ws);
    const existing = findRoomByWs(ws);
    if (existing) rooms.delete(existing.id);
    const roomId = generateRoomId();
    rooms.set(roomId, { host: { ws, deck }, guest: null });
    ws.send(JSON.stringify({ type: 'room_created', roomId }));
    ws.send(JSON.stringify({ type: 'waiting' }));
  }

  function handleJoinRoom(ws, roomId, deck) {
    const room = rooms.get(roomId);
    if (!room) { ws.send(JSON.stringify({ type: 'room_not_found' })); return; }
    if (room.guest) { ws.send(JSON.stringify({ type: 'room_full' })); return; }
    room.guest = { ws, deck };
    rooms.delete(roomId);
    _startGame(room.host, room.guest);
  }

  function _startGame(p1, p2) {
    const seed = Date.now();
    const state = createGame({
      seed,
      player1: { deck: buildDeck(p1.deck.cardIds) },
      player2: { deck: buildDeck(p2.deck.cardIds) },
    });
    if (p1.deck.name) state.players[0].deckName = p1.deck.name;
    if (p2.deck.name) state.players[1].deckName = p2.deck.name;
    const gameId = `g${++gameSeq}_${Date.now()}`;
    const seats = [
      { token: genToken(), ws: p1.ws, connected: true, graceTimer: null, chatHistory: [] },
      { token: genToken(), ws: p2.ws, connected: true, graceTimer: null, chatHistory: [] },
    ];
    const game = { gameId, state, seats, ended: false };
    games.set(gameId, game);
    p1.ws.gameId = gameId; p1.ws.seat = 0;
    p2.ws.gameId = gameId; p2.ws.seat = 1;
    p1.ws.send(JSON.stringify({ type: 'game_start', player: 0, state, gameId, token: seats[0].token }));
    p2.ws.send(JSON.stringify({ type: 'game_start', player: 1, state, gameId, token: seats[1].token }));
    return game;
  }

  function _broadcast(game, payload) {
    const data = JSON.stringify(payload);
    for (const seat of game.seats) {
      if (seat.connected && seat.ws) seat.ws.send(data);
    }
  }

  function _endGame(game, winner) {
    _broadcast(game, { type: 'game_end', winner });
    game.ended = true;
    for (const seat of game.seats) {
      if (seat.graceTimer) { clearTimeout(seat.graceTimer); seat.graceTimer = null; }
    }
    games.delete(game.gameId);
  }

  function handleCommand(ws, command) {
    const game = games.get(ws.gameId);
    if (!game || game.ended) return;
    game.state = processCommand(game.state, command);
    _broadcast(game, { type: 'state', state: game.state });
    const winner = checkWinner(game.state);
    if (winner !== null) _endGame(game, winner);
  }

  function handleChat(ws, text, scope) {
    const game = games.get(ws.gameId);
    if (!game || game.ended) return;
    if (typeof text !== 'string' || text.length === 0 || text.length > chatMaxLen) return;
    const seatIdx = ws.seat;
    const seat = game.seats[seatIdx];
    const now = Date.now();
    seat.chatHistory = seat.chatHistory.filter(ts => now - ts < chatRateLimit.window);
    if (seat.chatHistory.length >= chatRateLimit.max) return;
    seat.chatHistory.push(now);
    const ts = now;
    for (let i = 0; i < 2; i++) {
      if (!game.seats[i].connected || !game.seats[i].ws) continue;
      const from = seatIdx === i ? 'me' : 'opponent';
      game.seats[i].ws.send(JSON.stringify({ type: 'chat_message', from, text, scope, ts }));
    }
  }

  function handleConcede(ws) {
    const game = games.get(ws.gameId);
    if (!game || game.ended) return;
    _endGame(game, 1 - ws.seat);
  }

  function handleReconnect(ws, gameId, token) {
    const game = games.get(gameId);
    if (!game || game.ended) {
      ws.send(JSON.stringify({ type: 'reconnect_failed', reason: 'not_found' }));
      return;
    }
    const seatIdx = game.seats.findIndex(s => s.token === token);
    if (seatIdx === -1) {
      ws.send(JSON.stringify({ type: 'reconnect_failed', reason: 'bad_token' }));
      return;
    }
    const seat = game.seats[seatIdx];
    if (seat.ws && seat.ws !== ws) { try { seat.ws.close(); } catch (e) {} }
    if (seat.graceTimer) { clearTimeout(seat.graceTimer); seat.graceTimer = null; }
    seat.ws = ws;
    seat.connected = true;
    ws.gameId = gameId;
    ws.seat = seatIdx;
    ws.send(JSON.stringify({ type: 'reconnect_ok', player: seatIdx, state: game.state }));
    const other = game.seats[1 - seatIdx];
    if (other && other.connected && other.ws) {
      other.ws.send(JSON.stringify({ type: 'opponent_reconnected' }));
    }
  }

  function _onGraceExpire(gameId, seatIdx) {
    const game = games.get(gameId);
    if (!game || game.ended) return;
    const seat = game.seats[seatIdx];
    if (!seat || seat.connected) return;
    _broadcast(game, { type: 'opponent_left' });
    _endGame(game, 'draw');
    if (seat.graceTimer) { clearTimeout(seat.graceTimer); seat.graceTimer = null; }
  }

  function handleCancel(ws) {
    removeFromQueue(ws);
    const existing = findRoomByWs(ws);
    if (existing) {
      rooms.delete(existing.id);
      const other = existing.room.host.ws === ws ? existing.room.guest : existing.room.host;
      if (other && other.ws) other.ws.send(JSON.stringify({ type: 'opponent_left' }));
    }
    ws.send(JSON.stringify({ type: 'match_cancelled' }));
  }

  function handleClose(ws) {
    removeFromQueue(ws);
    const existing = findRoomByWs(ws);
    if (existing) {
      rooms.delete(existing.id);
      const other = existing.room.host.ws === ws ? existing.room.guest : existing.room.host;
      if (other && other.ws) other.ws.send(JSON.stringify({ type: 'opponent_left' }));
    }
    if (ws.gameId != null) {
      const game = games.get(ws.gameId);
      if (game && !game.ended) {
        const seatIdx = ws.seat;
        const seat = game.seats[seatIdx];
        if (seat && seat.ws === ws) {
          seat.connected = false;
          seat.ws = null;
          const other = game.seats[1 - seatIdx];
          if (other && other.connected && other.ws) {
            other.ws.send(JSON.stringify({ type: 'opponent_disconnected' }));
          }
          seat.graceTimer = setTimeout(() => _onGraceExpire(game.gameId, seatIdx), graceMs);
        }
      }
    }
  }

  return { handleMessage, handleClose, queue, rooms, games };
}

function startWSServer(port, enginePack, options = {}) {
  const WebSocket = require('ws');
  const wss = new WebSocket.Server({ port });
  const service = createRoomService({ ...enginePack, ...options });
  wss.on('connection', (ws) => {
    ws.on('message', (data) => service.handleMessage(ws, data));
    ws.on('close', () => service.handleClose(ws));
  });
  return { wss, service };
}

module.exports = { createRoomService, startWSServer };

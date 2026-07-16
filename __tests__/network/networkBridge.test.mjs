import { NetworkBridge } from '../../framework/network/networkBridge.mjs';
import { createChatStore } from '../../framework/network/chatStore.mjs';

describe('networkBridge', () => {
  function makeBridge(myIndex = 0) {
    const net = { sendCommand: () => {}, sendConcede: () => {} };
    const chatStore = createChatStore();
    const cardIndex = new Map([
      ['c1', { id: 'c1', name: '步兵', type: 'minion' }],
      ['c2', { id: 'c2', name: '火球术', type: 'spell', description: '造成3点伤害' }],
    ]);
    const initialState = {
      players: [
        { hand: [{ cardId: 'c1' }, { cardId: 'c2' }], field: [], baseHealth: 30, power: 3, maxPower: 10 },
        { hand: [], field: [{ id: 'm1', cardId: 'c1', attack: 2, health: 3 }], baseHealth: 30, power: 1, maxPower: 10 },
      ],
      currentPlayer: 0, turn: 1, phase: 'MAIN', winner: null,
      rng: { seed: 42, state: 42 },
    };
    const bridge = new NetworkBridge(initialState, myIndex, net, { chatStore, cardIndex });
    return { bridge, chatStore, net };
  }

  it('getState returns mirrored state for myIndex=0', () => {
    const { bridge } = makeBridge(0);
    const state = bridge.getState();
    expect(state.players[0].hand.length).toBe(2);
  });

  it('getAICommands returns empty array', () => {
    const { bridge } = makeBridge(0);
    expect(bridge.getAICommands()).toEqual([]);
  });

  it('concede sends to net', () => {
    const { bridge, net } = makeBridge(0);
    let conceded = false;
    net.sendConcede = () => { conceded = true; };
    bridge.concede();
    expect(conceded).toBe(true);
  });

  it('handleServerMessage game_end calls onGameEnd with mirrored winner', () => {
    const { bridge } = makeBridge(0);
    let result = null;
    bridge.onGameEnd = (w) => { result = w; };
    bridge.handleServerMessage({ type: 'game_end', winner: 0 });
    expect(result).toBe(0);
    bridge.handleServerMessage({ type: 'game_end', winner: 1 });
    expect(result).toBe(1);
    bridge.handleServerMessage({ type: 'game_end', winner: 'draw' });
    expect(result).toBe('draw');
  });

  it('diffActions generates summon log on PLAY_CARD', () => {
    const { bridge, chatStore } = makeBridge(0);
    bridge.setEngineFns({
      processCommand: (state) => ({
        ...state,
        players: [
          { ...state.players[0], hand: [state.players[0].hand[1]], field: [{ id: 'm_new', cardId: 'c1', attack: 2, health: 3 }] },
          state.players[1],
        ],
      }),
      getLegalCommands: () => [],
      checkWinner: () => null,
    });
    bridge.playCard(0, 0, null);
    const newState = {
      players: [
        { hand: [{ cardId: 'c2' }], field: [{ id: 'm_new', cardId: 'c1', attack: 2, health: 3 }], baseHealth: 30, power: 2, maxPower: 10 },
        { hand: [], field: [{ id: 'm1', cardId: 'c1', attack: 2, health: 3 }], baseHealth: 30, power: 1, maxPower: 10 },
      ],
      currentPlayer: 0, turn: 1, phase: 'MAIN', winner: null,
      rng: { seed: 42, state: 43 },
    };
    bridge.applyAuthoritative(newState);
    const msgs = chatStore.get();
    const summonMsg = msgs.find(m => m.text.includes('召唤了') && m.text.includes('步兵'));
    expect(summonMsg).toBeDefined();
  });

  it('diffActions generates spell log with effect description', () => {
    const { bridge, chatStore } = makeBridge(0);
    bridge.setEngineFns({
      processCommand: (state) => ({ ...state }),
      getLegalCommands: () => [],
      checkWinner: () => null,
    });
    bridge.playCard(1, 0, null);
    const newState = {
      players: [
        { hand: [{ cardId: 'c1' }], field: [], baseHealth: 30, power: 2, maxPower: 10 },
        { hand: [], field: [{ id: 'm1', cardId: 'c1', attack: 2, health: 3 }], baseHealth: 27, power: 1, maxPower: 10 },
      ],
      currentPlayer: 0, turn: 1, phase: 'MAIN', winner: null,
      rng: { seed: 42, state: 44 },
    };
    bridge.applyAuthoritative(newState);
    const msgs = chatStore.get();
    const spellMsg = msgs.find(m => m.text.includes('火球术') && m.text.includes('伤害'));
    expect(spellMsg).toBeDefined();
  });
});

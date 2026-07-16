import { createChatStore } from '../../framework/network/chatStore.mjs';

describe('chatStore', () => {
  it('add and get messages', () => {
    const store = createChatStore();
    store.add({ from: 'me', text: 'hi', ts: 1 });
    store.add({ from: 'opponent', text: 'hello', ts: 2 });
    expect(store.get()).toEqual([
      { from: 'me', text: 'hi', ts: 1 },
      { from: 'opponent', text: 'hello', ts: 2 },
    ]);
  });

  it('evicts oldest beyond maxBuffer', () => {
    const store = createChatStore(3);
    store.add({ text: 'a' });
    store.add({ text: 'b' });
    store.add({ text: 'c' });
    store.add({ text: 'd' });
    const msgs = store.get();
    expect(msgs.length).toBe(3);
    expect(msgs[0].text).toBe('b');
  });

  it('clear empties messages', () => {
    const store = createChatStore();
    store.add({ text: 'a' });
    store.clear();
    expect(store.get()).toEqual([]);
  });

  it('subscribe receives notifications', () => {
    const store = createChatStore();
    let count = 0;
    const unsub = store.subscribe(() => count++);
    store.add({ text: 'a' });
    store.add({ text: 'b' });
    expect(count).toBe(2);
    unsub();
    store.add({ text: 'c' });
    expect(count).toBe(2);
  });
});

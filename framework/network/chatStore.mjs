// framework/network/chatStore.mjs
export function createChatStore(maxBuffer = 100) {
  const messages = [];
  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => fn());
  }

  return {
    add(msg) {
      messages.push(msg);
      if (messages.length > maxBuffer) messages.shift();
      notify();
    },
    get() {
      return [...messages];
    },
    clear() {
      messages.length = 0;
      notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

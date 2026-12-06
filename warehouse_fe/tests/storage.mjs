const values = new Map();

// Model only browser storage; never read or write a real persisted session.
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
globalThis.window = { localStorage: storage };

// Sonner schedules individual dismissals with the browser animation frame API.
globalThis.requestAnimationFrame ??= (callback) => setTimeout(() => callback(Date.now()), 0);
globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);

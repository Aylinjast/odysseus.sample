/**
 * Spec-compliant in-memory Storage implementation with configurable byte quota
 * for deterministic Node.js unit testing (including QuotaExceededError simulation).
 */
export function createMockStorage({ maxChars = Infinity, initialEntries = {} } = {}) {
  const map = new Map(Object.entries(initialEntries));
  let quotaLimit = maxChars;

  function totalStoredChars(excludeKey = null) {
    let sum = 0;
    for (const [k, v] of map.entries()) {
      if (k === excludeKey) continue;
      sum += k.length + v.length;
    }
    return sum;
  }

  return {
    setMaxChars(limit) {
      quotaLimit = limit;
    },
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key) {
      const k = String(key);
      return map.has(k) ? map.get(k) : null;
    },
    setItem(key, value) {
      const k = String(key);
      const v = String(value);
      const projected = totalStoredChars(k) + k.length + v.length;
      if (projected > quotaLimit) {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        err.code = 22;
        throw err;
      }
      map.set(k, v);
    },
    removeItem(key) {
      map.delete(String(key));
    },
    clear() {
      map.clear();
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}
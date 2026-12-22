// Saved settings. Private windows and embedded pages can refuse storage, so nothing here may throw.
const memory = new Map();
export const store = {
  getItem(k) { try { return localStorage.getItem(k); } catch { return memory.get(k) ?? null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { memory.set(k, String(v)); } },
  removeItem(k) { try { localStorage.removeItem(k); } catch { memory.delete(k); } },
};

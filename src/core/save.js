// localStorage-backed progress store, injectable for tests / non-browser runs.

const KEY = 'curio.save.v1';

class MemoryStorage {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
}

export class SaveStore {
  constructor(storage) {
    this.storage =
      storage ?? (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : new MemoryStorage());
  }

  load() {
    try {
      return JSON.parse(this.storage.getItem(KEY)) ?? { boxes: {}, settings: {} };
    } catch {
      return { boxes: {}, settings: {} };
    }
  }

  _write(data) {
    this.storage.setItem(KEY, JSON.stringify(data));
  }

  box(id) {
    return this.load().boxes[id] ?? null;
  }

  setBox(id, state) {
    const data = this.load();
    data.boxes[id] = { ...(data.boxes[id] ?? {}), ...state };
    this._write(data);
  }

  get settings() {
    return this.load().settings ?? {};
  }

  setSetting(key, value) {
    const data = this.load();
    data.settings = { ...(data.settings ?? {}), [key]: value };
    this._write(data);
  }
}

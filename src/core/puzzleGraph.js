// Runtime state machine for a box's puzzle graph. Pure logic — no DOM, no three.js.
// Node types: 'clue' (inspect to discover), 'item' (pick up), 'combine' (two held
// items -> this node becomes a held item), 'mechanism' (kinds: alignment, dial,
// slide, apply, open). An item/combine requirement is satisfied while HELD; clue
// and mechanism requirements once done. apply/open mechanisms with an `item`
// field consume that item; combines consume both inputs.

export class PuzzleGraph {
  constructor(def, { slots = 6 } = {}) {
    this.def = def;
    this.nodes = new Map(def.nodes.map((n) => [n.id, n]));
    this.slots = slots;
    this.done = new Set();
    this.held = new Set();
    this.consumed = new Set();
    this._listeners = new Map();
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, []);
    this._listeners.get(event).push(fn);
  }

  _emit(event, payload) {
    for (const fn of this._listeners.get(event) ?? []) fn(payload);
  }

  node(id) {
    const n = this.nodes.get(id);
    if (!n) throw new Error(`unknown node: ${id}`);
    return n;
  }

  isDone(id) {
    return this.done.has(id);
  }

  _satisfied(reqId) {
    const n = this.node(reqId);
    if (n.type === 'item' || n.type === 'combine') return this.held.has(reqId);
    return this.done.has(reqId);
  }

  reqsMet(id) {
    return (this.node(id).requires ?? []).every((r) => this._satisfied(r));
  }

  isAvailable(id) {
    return !this.done.has(id) && this.reqsMet(id);
  }

  availableNodes() {
    return [...this.nodes.values()].filter((n) => this.isAvailable(n.id));
  }

  get solvedMechanismCount() {
    return [...this.done].filter((id) => this.node(id).type === 'mechanism').length;
  }

  get complete() {
    return this.done.has(this.def.goal);
  }

  /** Perform a node's action. Returns { ok, reason? }. */
  do(id) {
    const n = this.node(id);
    if (this.done.has(id)) return { ok: false, reason: 'already-done' };
    if (!this.reqsMet(id)) return { ok: false, reason: 'requirements-not-met' };

    if (n.type === 'item') {
      if (this.held.size >= this.slots) return { ok: false, reason: 'inventory-full' };
      this.held.add(id);
    } else if (n.type === 'combine') {
      for (const from of n.from) {
        this.held.delete(from);
        this.consumed.add(from);
      }
      this.held.add(id);
    } else if (n.type === 'mechanism' && n.item) {
      this.held.delete(n.item);
      this.consumed.add(n.item);
    }

    this.done.add(id);
    this._emit('node', n);
    this._emit(n.type, n);
    if (this.complete) this._emit('complete', this.def);
    return { ok: true };
  }

  /** Find the combine node matching a pair of held items, if any. */
  combineFor(a, b) {
    return [...this.nodes.values()].find(
      (n) =>
        n.type === 'combine' &&
        !this.done.has(n.id) &&
        n.from.length === 2 &&
        n.from.includes(a) &&
        n.from.includes(b) &&
        a !== b
    );
  }

  serialize() {
    return { done: [...this.done], held: [...this.held], consumed: [...this.consumed] };
  }

  restore(state) {
    this.done = new Set(state.done ?? []);
    this.held = new Set(state.held ?? []);
    this.consumed = new Set(state.consumed ?? []);
  }
}

// 6-slot inventory with selection + combine pairing. Pure logic; the UI layer
// renders it and PuzzleGraph owns what combinations are valid.

export class Inventory {
  constructor(slots = 6) {
    this.slots = slots;
    this.items = []; // node ids, in pickup order
    this.selected = null;
  }

  get count() {
    return this.items.length;
  }

  get full() {
    return this.items.length >= this.slots;
  }

  has(id) {
    return this.items.includes(id);
  }

  add(id) {
    if (this.full || this.has(id)) return false;
    this.items.push(id);
    return true;
  }

  remove(id) {
    const i = this.items.indexOf(id);
    if (i === -1) return false;
    this.items.splice(i, 1);
    if (this.selected === id) this.selected = null;
    return true;
  }

  /** Toggle selection. Returns the now-selected id or null. */
  select(id) {
    if (!this.has(id)) return this.selected;
    this.selected = this.selected === id ? null : id;
    return this.selected;
  }

  /** Sync from a PuzzleGraph's held set (after combine/apply consume items). */
  syncFrom(held) {
    this.items = this.items.filter((id) => held.has(id));
    for (const id of held) if (!this.items.includes(id)) this.items.push(id);
    if (this.selected && !this.has(this.selected)) this.selected = null;
  }
}

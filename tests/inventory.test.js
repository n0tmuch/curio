import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventory } from '../src/core/inventory.js';
import { HintSystem } from '../src/core/hints.js';
import { PuzzleGraph } from '../src/core/puzzleGraph.js';
import { SaveStore } from '../src/core/save.js';
import musicbox from '../src/boxes/graphs/musicbox.json' with { type: 'json' };

test('inventory caps at 6 slots', () => {
  const inv = new Inventory(6);
  for (let i = 0; i < 6; i++) assert.ok(inv.add(`item${i}`));
  assert.equal(inv.add('item7'), false);
  assert.equal(inv.count, 6);
});

test('inventory rejects duplicates, removes cleanly', () => {
  const inv = new Inventory();
  inv.add('a');
  assert.equal(inv.add('a'), false);
  assert.ok(inv.remove('a'));
  assert.equal(inv.remove('a'), false);
});

test('selection toggles and clears when item is consumed', () => {
  const inv = new Inventory();
  inv.add('a');
  inv.add('b');
  assert.equal(inv.select('a'), 'a');
  assert.equal(inv.select('a'), null);
  inv.select('a');
  inv.syncFrom(new Set(['b'])); // 'a' consumed elsewhere
  assert.equal(inv.selected, null);
  assert.deepEqual(inv.items, ['b']);
});

test('syncFrom adds newly held items (combine results)', () => {
  const inv = new Inventory();
  inv.add('a');
  inv.add('b');
  inv.syncFrom(new Set(['combined']));
  assert.deepEqual(inv.items, ['combined']);
});

test('hints escalate nudge -> direction -> exact and track usage', () => {
  const g = new PuzzleGraph(musicbox);
  const h = new HintSystem(musicbox);
  const h1 = h.next(g);
  assert.equal(h1.node.id, 'side_panel'); // only actionable mechanism at start
  assert.equal(h1.tier, 0);
  const h2 = h.next(g);
  assert.equal(h2.tier, 1);
  const h3 = h.next(g);
  assert.equal(h3.tier, 2);
  assert.equal(h.next(g).tier, 2); // stays at exact
  assert.equal(h.used, 4);
});

test('hint target moves to the next available step as the graph progresses', () => {
  const g = new PuzzleGraph(musicbox);
  const h = new HintSystem(musicbox);
  g.do('side_panel');
  g.do('winding_key');
  const hint = h.next(g);
  assert.equal(hint.node.id, 'winding_socket');
});

test('save store round-trips box state and settings', () => {
  const s = new SaveStore(); // memory storage outside the browser
  s.setBox('musicbox', { done: ['side_panel'], timeMs: 1234, hints: 2 });
  s.setBox('musicbox', { completed: true });
  assert.equal(s.box('musicbox').timeMs, 1234);
  assert.equal(s.box('musicbox').completed, true);
  s.setSetting('muted', true);
  assert.equal(s.settings.muted, true);
  assert.equal(s.box('nope'), null);
});

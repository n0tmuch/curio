import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, validate } from '../src/core/solver.js';
import { PuzzleGraph } from '../src/core/puzzleGraph.js';
import musicbox from '../src/boxes/graphs/musicbox.json' with { type: 'json' };
import orrery from '../src/boxes/graphs/orrery.json' with { type: 'json' };
import navigator from '../src/boxes/graphs/navigator.json' with { type: 'json' };

const GRAPHS = [musicbox, orrery, navigator];

for (const def of GRAPHS) {
  test(`${def.id}: structurally valid`, () => {
    assert.deepEqual(validate(def), []);
  });

  test(`${def.id}: completable with no dead ends, full coverage`, () => {
    const r = solve(def);
    assert.deepEqual(r.errors, []);
    assert.ok(r.ok);
    assert.equal(r.steps, def.nodes.length, 'every node visited exactly once');
    assert.equal(r.order.at(-1) === def.goal || r.order.includes(def.goal), true);
  });

  test(`${def.id}: 8-12 steps with required mechanism mix`, () => {
    assert.ok(def.nodes.length >= 8 && def.nodes.length <= 12);
    const kinds = def.nodes.filter((n) => n.type === 'mechanism').map((n) => n.kind);
    assert.ok(kinds.includes('alignment'), 'has a viewpoint alignment');
    assert.ok(kinds.includes('dial'), 'has a code dial');
    assert.ok(kinds.includes('slide'), 'has a hidden sliding panel');
    assert.ok(def.nodes.some((n) => n.type === 'combine'), 'has an item combine');
  });

  test(`${def.id}: inventory never exceeds 6 slots (hoarder walk)`, () => {
    const r = solve(def);
    assert.ok(r.maxHeld <= 6, `maxHeld ${r.maxHeld}`);
  });

  test(`${def.id}: every clue discovered before the mechanism that needs it`, () => {
    const r = solve(def);
    const pos = new Map(r.order.map((id, i) => [id, i]));
    for (const n of def.nodes) {
      if (n.type === 'mechanism' && n.kind === 'dial') {
        for (const c of n.codeClues) {
          assert.ok(pos.get(c) < pos.get(n.id), `${c} before ${n.id}`);
        }
      }
    }
  });

  test(`${def.id}: alignment mechanisms carry a target direction`, () => {
    for (const n of def.nodes) {
      if (n.kind === 'alignment') {
        assert.ok(Array.isArray(n.target) && n.target.length === 3);
      }
    }
  });

  test(`${def.id}: story fragment present`, () => {
    assert.ok(def.story?.title && def.story?.text?.length > 50);
  });
}

test('solver rejects a dead-end graph (unreachable requirement)', () => {
  const bad = {
    id: 'bad',
    goal: 'open',
    nodes: [
      { id: 'a', type: 'clue', requires: ['open'] },
      { id: 's', type: 'mechanism', kind: 'slide', requires: [], hints: ['x', 'y', 'z'] },
      { id: 'i1', type: 'item', requires: ['s'] },
      { id: 'i2', type: 'item', requires: ['s'] },
      { id: 'c', type: 'combine', from: ['i1', 'i2'], requires: ['i1', 'i2'], hints: ['x', 'y', 'z'] },
      { id: 'cl', type: 'clue', requires: [] },
      { id: 'd', type: 'mechanism', kind: 'dial', code: [1], codeClues: ['cl'], requires: ['cl'], hints: ['x', 'y', 'z'] },
      { id: 'al', type: 'mechanism', kind: 'alignment', requires: [], target: [0, 0, 1], hints: ['x', 'y', 'z'] },
      { id: 'open', type: 'mechanism', kind: 'open', requires: ['a', 'c', 'd', 'al'], hints: ['x', 'y', 'z'] }
    ]
  };
  const r = solve(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('cycle') || e.includes('dead end')));
});

test('solver rejects a dial whose code clue is not required (clue after need)', () => {
  const bad = {
    id: 'bad2',
    goal: 'd',
    nodes: [
      { id: 'cl', type: 'clue', requires: [] },
      { id: 'd', type: 'mechanism', kind: 'dial', code: [1], codeClues: ['cl'], requires: [], hints: ['x', 'y', 'z'] }
    ]
  };
  assert.ok(validate(bad).some((e) => e.includes('clue before need')));
});

test('puzzle graph runtime: combine consumes inputs and frees slots', () => {
  const g = new PuzzleGraph(musicbox);
  g.do('side_panel');
  g.do('winding_key');
  g.do('winding_socket'); // consumes key
  assert.equal(g.held.has('winding_key'), false);
  assert.ok(g.consumed.has('winding_key'));
  g.do('lid_engraving');
  g.do('drum_pins');
  g.do('front_flap');
  g.do('tumbler_dials');
  g.do('silver_crank');
  g.do('split_rose');
  g.do('ebony_grip');
  assert.equal(g.held.size, 2);
  const combo = g.combineFor('silver_crank', 'ebony_grip');
  assert.equal(combo.id, 'crank_assembly');
  g.do(combo.id);
  assert.deepEqual([...g.held], ['crank_assembly']);
  const r = g.do('final_winder');
  assert.ok(r.ok);
  assert.ok(g.complete);
  assert.equal(g.held.size, 0);
});

test('puzzle graph runtime: refuses unavailable nodes', () => {
  const g = new PuzzleGraph(orrery);
  assert.equal(g.do('ring_dials').ok, false);
  assert.equal(g.do('ring_dials').reason, 'requirements-not-met');
});

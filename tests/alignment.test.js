import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlignmentDetector, dot } from '../src/core/alignment.js';

const deg = (d) => (d * Math.PI) / 180;
// Direction rotated `d` degrees away from +Z in the XZ plane.
const off = (d) => [Math.sin(deg(d)), 0, Math.cos(deg(d))];

test('dot normalizes inputs', () => {
  assert.ok(Math.abs(dot([0, 0, 10], [0, 0, 0.1]) - 1) < 1e-9);
});

test('locks only after the full 0.5s hold inside tolerance', () => {
  const a = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  assert.equal(a.update([0, 0, 1], 0), 'holding');
  assert.equal(a.update([0, 0, 1], 499), 'holding');
  assert.equal(a.progress(499) < 1, true);
  assert.equal(a.update([0, 0, 1], 500), 'locked');
  assert.equal(a.progress(500), 1);
});

test('tolerance boundary: 7.9deg inside, 8.1deg outside', () => {
  const a = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  assert.equal(a.update(off(7.9), 0), 'holding');
  const b = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  assert.equal(b.update(off(8.1), 0), 'idle');
});

test('leaving tolerance resets the hold timer', () => {
  const a = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  a.update([0, 0, 1], 0);
  a.update(off(20), 300); // drift out
  assert.equal(a.update([0, 0, 1], 400), 'holding');
  assert.equal(a.update([0, 0, 1], 850), 'holding'); // only 450ms since re-entry
  assert.equal(a.update([0, 0, 1], 900), 'locked');
});

test('locked is sticky even if the camera moves away', () => {
  const a = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  a.update([0, 0, 1], 0);
  a.update([0, 0, 1], 600);
  assert.equal(a.update(off(90), 700), 'locked');
});

test('closeness rises toward 1 at perfect alignment', () => {
  const a = new AlignmentDetector({ target: [0, 0, 1], toleranceDeg: 8, holdMs: 500 });
  assert.equal(a.closeness(off(90)), 0);
  assert.ok(a.closeness(off(4)) > 0 && a.closeness(off(4)) < 1);
  assert.ok(Math.abs(a.closeness([0, 0, 1]) - 1) < 1e-9);
});

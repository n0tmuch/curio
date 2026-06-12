// Minimal tween pump for mechanism animations (slides, lids, drawers).
const active = new Set();

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function tween({ dur = 600, ease = easeInOut, step, done }) {
  return new Promise((resolve) => {
    active.add({ t: 0, dur, ease, step, done: () => { done?.(); resolve(); } });
  });
}

export function updateTweens(dtMs) {
  for (const tw of [...active]) {
    tw.t = Math.min(1, tw.t + dtMs / tw.dur);
    tw.step(tw.ease(tw.t), tw.t);
    if (tw.t >= 1) {
      active.delete(tw);
      tw.done();
    }
  }
}

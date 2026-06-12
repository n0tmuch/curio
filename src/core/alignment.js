// Viewpoint-alignment detection: camera direction vs target direction via
// dot product. Within tolerance held for holdMs -> locked (sticky). Pure math.

function norm(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function dot(a, b) {
  const na = norm(a);
  const nb = norm(b);
  return na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2];
}

export class AlignmentDetector {
  constructor({ target, toleranceDeg = 8, holdMs = 500 }) {
    this.target = norm(target);
    this.cosTol = Math.cos((toleranceDeg * Math.PI) / 180);
    this.holdMs = holdMs;
    this.enteredAt = null;
    this.locked = false;
  }

  /** Closeness 0..1 for visual feedback (1 = perfectly aligned). */
  closeness(dir) {
    return Math.max(0, (dot(dir, this.target) - this.cosTol) / (1 - this.cosTol));
  }

  /** Feed camera view direction each frame. Returns 'idle'|'holding'|'locked'. */
  update(dir, now) {
    if (this.locked) return 'locked';
    const inside = dot(dir, this.target) >= this.cosTol - 1e-12;
    if (!inside) {
      this.enteredAt = null;
      return 'idle';
    }
    if (this.enteredAt === null) this.enteredAt = now;
    if (now - this.enteredAt >= this.holdMs) {
      this.locked = true;
      return 'locked';
    }
    return 'holding';
  }

  /** Hold progress 0..1 while holding. */
  progress(now) {
    if (this.locked) return 1;
    if (this.enteredAt === null) return 0;
    return Math.min(1, (now - this.enteredAt) / this.holdMs);
  }
}

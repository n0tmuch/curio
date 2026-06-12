// Inertial orbit camera: drag to rotate (velocity + damping, no snap),
// wheel/pinch to zoom, eased programmatic transitions for detail views.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 0.5, 0);
    this.theta = 0.5;
    this.phi = 1.15; // polar angle from +Y
    this.radius = 4.2;
    this.velTheta = 0;
    this.velPhi = 0;
    this.minRadius = 1.6;
    this.maxRadius = 7;
    this.minPhi = 0.35;
    this.maxPhi = 1.62; // slightly below horizon, enough to peek under skirts
    // feel-variant params
    this.damping = 3.2; // 1/s — lower = heavier inertia
    this.rotateSpeed = 1.0;
    this.zoomSpeed = 1.0;
    this.enabled = true;

    this._dragging = false;
    this._pointers = new Map();
    this._pinchDist = 0;
    this._last = { x: 0, y: 0, t: 0 };
    this._trans = null;
    this.dragDistance = 0; // screen px this gesture, for tap-vs-drag
    this.externalDrag = null; // when a slide-panel claims the gesture

    dom.addEventListener('pointerdown', (e) => this._down(e));
    dom.addEventListener('pointermove', (e) => this._move(e));
    dom.addEventListener('pointerup', (e) => this._up(e));
    dom.addEventListener('pointercancel', (e) => this._up(e));
    dom.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
  }

  _down(e) {
    this.dom.setPointerCapture?.(e.pointerId);
    this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._pointers.size === 2) {
      const [a, b] = [...this._pointers.values()];
      this._pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
    this._dragging = true;
    this.dragDistance = 0;
    this._last = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.velTheta = 0;
    this.velPhi = 0;
  }

  _move(e) {
    if (!this._pointers.has(e.pointerId)) return;
    this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this._pointers.size === 2) {
      const [a, b] = [...this._pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this._pinchDist > 0) {
        this.radius = THREE.MathUtils.clamp(
          this.radius * (this._pinchDist / d) ** this.zoomSpeed,
          this.minRadius,
          this.maxRadius
        );
      }
      this._pinchDist = d;
      return;
    }
    if (!this._dragging) return;

    const dx = e.clientX - this._last.x;
    const dy = e.clientY - this._last.y;
    this.dragDistance += Math.abs(dx) + Math.abs(dy);

    if (this.externalDrag) {
      this.externalDrag(dx, dy, e);
      this._last = { x: e.clientX, y: e.clientY, t: performance.now() };
      return;
    }
    if (!this.enabled || this._trans) return;

    const k = (this.rotateSpeed * 5.2) / this.dom.clientHeight;
    this.theta -= dx * k;
    this.phi = THREE.MathUtils.clamp(this.phi - dy * k, this.minPhi, this.maxPhi);
    const now = performance.now();
    const dt = Math.max(8, now - this._last.t) / 1000;
    this.velTheta = (-dx * k) / dt;
    this.velPhi = (-dy * k) / dt;
    this._last = { x: e.clientX, y: e.clientY, t: now };
  }

  _up(e) {
    this._pointers.delete(e.pointerId);
    if (this._pointers.size < 2) this._pinchDist = 0;
    if (this._pointers.size === 0) this._dragging = false;
  }

  _wheel(e) {
    e.preventDefault();
    if (!this.enabled || this._trans) return;
    const s = Math.exp((e.deltaY / 600) * this.zoomSpeed);
    this.radius = THREE.MathUtils.clamp(this.radius * s, this.minRadius, this.maxRadius);
  }

  /** Direction from orbit target toward the camera (for alignment checks). */
  viewDir(out = new THREE.Vector3()) {
    return out.copy(this.camera.position).sub(this.target).normalize();
  }

  pose() {
    return { theta: this.theta, phi: this.phi, radius: this.radius, target: this.target.clone() };
  }

  easeTo(pose, durMs = 900) {
    return new Promise((resolve) => {
      // unwrap theta so we take the short way around
      let toTheta = pose.theta ?? this.theta;
      while (toTheta - this.theta > Math.PI) toTheta -= TAU;
      while (toTheta - this.theta < -Math.PI) toTheta += TAU;
      this._trans = {
        from: { theta: this.theta, phi: this.phi, radius: this.radius, target: this.target.clone() },
        to: {
          theta: toTheta,
          phi: pose.phi ?? this.phi,
          radius: pose.radius ?? this.radius,
          target: pose.target ? pose.target.clone() : this.target.clone(),
        },
        t: 0,
        durMs,
        resolve,
      };
      this.velTheta = 0;
      this.velPhi = 0;
    });
  }

  update(dt) {
    if (this._trans) {
      const tr = this._trans;
      tr.t = Math.min(1, tr.t + (dt * 1000) / tr.durMs);
      const k = easeInOut(tr.t);
      this.theta = THREE.MathUtils.lerp(tr.from.theta, tr.to.theta, k);
      this.phi = THREE.MathUtils.lerp(tr.from.phi, tr.to.phi, k);
      this.radius = THREE.MathUtils.lerp(tr.from.radius, tr.to.radius, k);
      this.target.lerpVectors(tr.from.target, tr.to.target, k);
      if (tr.t >= 1) {
        this._trans = null;
        tr.resolve();
      }
    } else if (!this._dragging || this.externalDrag) {
      // inertia
      const decay = Math.exp(-this.damping * dt);
      this.velTheta *= decay;
      this.velPhi *= decay;
      this.theta += this.velTheta * dt;
      this.phi = THREE.MathUtils.clamp(this.phi + this.velPhi * dt, this.minPhi, this.maxPhi);
      if (this.phi === this.minPhi || this.phi === this.maxPhi) this.velPhi = 0;
    }

    const sp = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sp * Math.cos(this.theta)
    );
    this.camera.lookAt(this.target);
  }
}

// Generic interaction layer: binds a box's puzzle graph to its 3D parts.
// Builders provide geometry + per-node part specs; this runtime handles taps,
// slide drags, dial ratchets, item pickup/apply/combine, viewpoint alignment,
// save/restore, and the completion flow.
import * as THREE from 'three';
import { PuzzleGraph } from '../core/puzzleGraph.js';
import { Inventory } from '../core/inventory.js';
import { HintSystem } from '../core/hints.js';
import { AlignmentDetector } from '../core/alignment.js';
import { tween, easeOut } from './tween.js';

const STEP = (Math.PI * 2) / 10; // dial detent

export class BoxRuntime {
  constructor({ def, built, stage, rig, ui, audio, save, onComplete, alignToleranceDeg = 9 }) {
    this.def = def;
    this.built = built; // { group, center, parts, engravings, update, open }
    this.stage = stage;
    this.rig = rig;
    this.ui = ui;
    this.audio = audio;
    this.save = save;
    this.onComplete = onComplete;

    this.graph = new PuzzleGraph(def);
    this.inventory = new Inventory(6);
    this.hints = new HintSystem(def);
    this.dialValues = new Map();
    this.detectors = new Map();
    this.cardOpen = false;
    this.finished = false;
    this._ray = new THREE.Raycaster();
    this._slideDrag = null;
    this._tmp = new THREE.Vector3();

    for (const n of def.nodes) {
      if (n.type === 'mechanism' && n.kind === 'dial') {
        this.dialValues.set(n.id, new Array(n.code.length).fill(0));
      }
      if (n.type === 'mechanism' && n.kind === 'alignment') {
        this.detectors.set(n.id, new AlignmentDetector({ target: n.target, toleranceDeg: alignToleranceDeg, holdMs: 500 }));
      }
    }

    // restore progress
    const saved = save.box(def.id);
    const prevElapsed = saved?.timeMs && !saved?.completed ? saved.timeMs : 0;
    this.startedAt = performance.now() - prevElapsed;
    this.hints.used = saved?.completed ? 0 : saved?.hintsUsed ?? 0;
    if (saved?.graph && !saved.completed) {
      this.graph.restore(saved.graph);
      this.inventory.syncFrom(this.graph.held);
      for (const id of this.graph.done) this._applySolvedVisual(this.graph.node(id), true);
      for (const [id, det] of this.detectors) if (this.graph.isDone(id)) det.locked = true;
    }
    this._refreshVisibility();
    this._refreshEngravings();

    this._onDown = (e) => this._pointerDown(e);
    this._onUp = (e) => this._pointerUp(e);
    stage.renderer.domElement.addEventListener('pointerdown', this._onDown);
    stage.renderer.domElement.addEventListener('pointerup', this._onUp);

    ui.renderInventory(this.inventory, def, (id) => this._slotTapped(id));
  }

  dispose() {
    const el = this.stage.renderer.domElement;
    el.removeEventListener('pointerdown', this._onDown);
    el.removeEventListener('pointerup', this._onUp);
  }

  get elapsedMs() {
    return performance.now() - this.startedAt;
  }

  // ---------- pointer handling ----------

  _raycastNode(e) {
    const el = this.stage.renderer.domElement;
    const p = new THREE.Vector2(
      (e.clientX / el.clientWidth) * 2 - 1,
      -(e.clientY / el.clientHeight) * 2 + 1
    );
    this._ray.setFromCamera(p, this.stage.camera);
    const hits = this._ray.intersectObjects([this.built.group], true);
    for (const h of hits) {
      let o = h.object;
      while (o) {
        if (o.userData.nodeId && o.visible) return { nodeId: o.userData.nodeId, point: h.point };
        o = o.parent;
      }
    }
    return null;
  }

  _pointerDown(e) {
    if (this.cardOpen || this.finished) return;
    const hit = this._raycastNode(e);
    if (!hit) return;
    const node = this.graph.node(hit.nodeId);
    const part = this.built.parts[hit.nodeId];
    if (node.kind === 'slide' && part?.slide && !this.graph.isDone(node.id)) {
      this._beginSlide(node, part);
    }
  }

  _beginSlide(node, part) {
    const available = this.graph.isAvailable(node.id);
    const mesh = part.slide.mesh ?? part.meshes[0];
    if (!part.slide.basePos) part.slide.basePos = mesh.position.clone();
    const axisWorld = part.slide.axis.clone().transformDirection(this.built.group.matrixWorld);
    // screen-space direction of the slide axis, for projecting pointer deltas
    const p0 = mesh.getWorldPosition(new THREE.Vector3()).project(this.stage.camera);
    const p1 = mesh.getWorldPosition(new THREE.Vector3()).add(axisWorld).project(this.stage.camera);
    const el = this.stage.renderer.domElement;
    const sx = ((p1.x - p0.x) * el.clientWidth) / 2;
    const sy = (-(p1.y - p0.y) * el.clientHeight) / 2;
    const len = Math.hypot(sx, sy) || 1;

    this._slideDrag = { node, part, mesh, progress: part.slide.progress ?? 0, dirX: sx / len, dirY: sy / len, available, moved: false };
    let lastSound = 0;
    this.rig.externalDrag = (dx, dy) => {
      const d = this._slideDrag;
      if (!d) return;
      const along = (dx * d.dirX + dy * d.dirY) / (len * 1.15);
      const max = d.available ? 1 : 0.05;
      d.progress = THREE.MathUtils.clamp(d.progress + along, 0, max);
      d.moved = true;
      d.mesh.position.copy(d.part.slide.basePos).addScaledVector(d.part.slide.axis, d.part.slide.dist * d.progress);
      const now = performance.now();
      if (Math.abs(along) > 0.004 && now - lastSound > 240) {
        this.audio.slide();
        lastSound = now;
      }
    };
  }

  _endSlide() {
    const d = this._slideDrag;
    if (!d) return;
    this._slideDrag = null;
    this.rig.externalDrag = null;
    d.part.slide.progress = d.progress;
    if (!d.available) {
      if (d.moved) {
        this.audio.thud();
        this.ui.toast('It won’t budge. Something still holds it.');
      }
      tween({ dur: 260, ease: easeOut, step: (k) => {
        d.mesh.position.copy(d.part.slide.basePos).addScaledVector(d.part.slide.axis, d.part.slide.dist * d.progress * (1 - k));
      }, done: () => { d.part.slide.progress = 0; } });
      return;
    }
    if (d.progress > 0.72) {
      tween({ dur: 320, ease: easeOut, step: (k) => {
        const p = d.progress + (1 - d.progress) * k;
        d.mesh.position.copy(d.part.slide.basePos).addScaledVector(d.part.slide.axis, d.part.slide.dist * p);
      }, done: () => { d.part.slide.progress = 1; } });
      this._doNode(d.node);
    } else {
      const from = d.progress;
      tween({ dur: 320, ease: easeOut, step: (k) => {
        const p = from * (1 - k);
        d.mesh.position.copy(d.part.slide.basePos).addScaledVector(d.part.slide.axis, d.part.slide.dist * p);
      }, done: () => { d.part.slide.progress = 0; } });
    }
  }

  _pointerUp(e) {
    if (this._slideDrag) {
      this._endSlide();
      return;
    }
    if (this.cardOpen || this.finished) return;
    if (this.rig.dragDistance > 9) return; // it was an orbit, not a tap
    const hit = this._raycastNode(e);
    if (!hit) return;
    this._tap(this.graph.node(hit.nodeId), hit.point);
  }

  _tap(node, point) {
    const part = this.built.parts[node.id];
    switch (node.type) {
      case 'clue':
        return this._inspect(node, part);
      case 'item':
        return this._pickup(node, part);
      case 'mechanism':
        if (node.kind === 'dial') return this._dialTap(node, part, point);
        if (node.kind === 'apply' || node.kind === 'open') return this._applyTap(node);
        if (node.kind === 'alignment') {
          return this.ui.toast(node.desc);
        }
        if (node.kind === 'slide') return; // handled by drag
    }
  }

  async _inspect(node, part) {
    this.audio.click();
    this.cardOpen = true;
    const prev = this.rig.pose();
    if (part?.view) await this.rig.easeTo(this._viewPose(part.view), 850);
    if (!this.graph.isDone(node.id)) this._doNode(node, { silent: true });
    this.ui.showClueCard(node, async () => {
      if (part?.view) await this.rig.easeTo(prev, 750);
      this.cardOpen = false;
    });
  }

  _viewPose(v) {
    return { theta: v.theta, phi: v.phi, radius: v.radius, target: v.target ? new THREE.Vector3(...v.target) : this.rig.target };
  }

  _pickup(node, part) {
    if (!this.graph.isAvailable(node.id)) {
      this.audio.thud();
      return this.ui.toast('It won’t come free yet.');
    }
    const r = this._doNode(node);
    if (!r.ok) {
      if (r.reason === 'inventory-full') this.ui.toast('Your hands are full.');
      return;
    }
    this.audio.pickup();
    const mesh = part?.meshes?.[0];
    if (mesh) {
      const s0 = mesh.scale.clone();
      tween({ dur: 420, ease: easeOut, step: (k) => {
        mesh.scale.copy(s0).multiplyScalar(1 - k);
        mesh.position.y += 0.004;
      }, done: () => { mesh.visible = false; } });
    }
    this.ui.toast(node.name);
  }

  _dialTap(node, part, point) {
    if (!this.graph.isAvailable(node.id) || this.graph.isDone(node.id)) {
      if (!this.graph.isDone(node.id)) {
        this.audio.thud();
        this.ui.toast('The dials are stiff — locked, somehow.');
      }
      return;
    }
    // step whichever dial the tap landed nearest
    let idx = 0;
    let best = Infinity;
    part.dial.meshes.forEach((m, i) => {
      const d = m.getWorldPosition(new THREE.Vector3()).distanceTo(point);
      if (d < best) {
        best = d;
        idx = i;
      }
    });
    this._stepDial(node, part, idx);
  }

  stepDial(nodeId, idx) {
    const node = this.graph.node(nodeId);
    const part = this.built.parts[nodeId];
    if (!this.graph.isAvailable(nodeId) || this.graph.isDone(nodeId)) {
      this.audio.thud();
      return;
    }
    this._stepDial(node, part, idx);
  }

  _stepDial(node, part, idx) {
    const values = this.dialValues.get(node.id);
    values[idx] = (values[idx] + 1) % 10;
    this.audio.ratchet();
    const mesh = part.dial.meshes[idx];
    const target = -values[idx] * STEP;
    const from = mesh.rotation[part.dial.axis];
    tween({ dur: 180, ease: easeOut, step: (k) => {
      mesh.rotation[part.dial.axis] = from + (target - from) * k;
    } });
    if (values.every((v, i) => v === node.code[i])) {
      setTimeout(() => {
        this.audio.clunk();
        this._doNode(node);
      }, 260);
    }
  }

  _applyTap(node) {
    if (this.graph.isDone(node.id)) return;
    if (!this.graph.isAvailable(node.id)) {
      if (node.item && this.graph.held.has(node.item) && this.inventory.selected !== node.item) {
        return this.ui.toast('Perhaps something you carry fits here — choose it first.');
      }
      if (node.item) return this.ui.toast('Something is missing here.');
      this.audio.thud();
      return this.ui.toast('It doesn’t move. Not yet.');
    }
    if (node.item) {
      if (this.inventory.selected !== node.item) {
        return this.ui.toast('Perhaps something you carry fits here — choose it first.');
      }
      this.audio.click();
    }
    this._doNode(node);
  }

  _slotTapped(id) {
    const sel = this.inventory.selected;
    if (!sel || sel === id) {
      this.inventory.select(id);
    } else {
      const combo = this.graph.combineFor(sel, id);
      if (combo && this.graph.isAvailable(combo.id)) {
        this._doNode(combo);
      } else {
        this.ui.toast('They don’t fit together.');
        this.inventory.selected = null;
        this.inventory.select(id);
      }
    }
    this.ui.renderInventory(this.inventory, this.def, (i) => this._slotTapped(i));
  }

  requestHint() {
    const h = this.hints.next(this.graph);
    if (!h) return;
    this.ui.showHint(h);
    this._persist();
  }

  // ---------- graph + visuals ----------

  _doNode(node, { silent = false } = {}) {
    const r = this.graph.do(node.id);
    if (!r.ok) return r;
    if (!silent) this._solvedFeedback(node);
    this._applySolvedVisual(node, false);
    this.inventory.syncFrom(this.graph.held);
    this.ui.renderInventory(this.inventory, this.def, (i) => this._slotTapped(i));
    this._refreshVisibility();
    this._refreshEngravings();
    if (node.type === 'mechanism') this.audio.setLayers(Math.min(5, this.graph.solvedMechanismCount));
    this._persist();
    if (this.graph.complete && !this.finished) {
      this.finished = true;
      setTimeout(() => this._finish(), 700);
    }
    return r;
  }

  _solvedFeedback(node) {
    if (node.type === 'combine') {
      this.audio.combineSnap();
      this.ui.toast(node.desc);
    } else if (node.type === 'mechanism') {
      if (node.kind === 'alignment') this.audio.chime();
      else this.audio.clunk();
    }
  }

  _applySolvedVisual(node, instant) {
    const part = this.built.parts[node.id];
    if (!part) return;
    if (node.kind === 'slide' && part.slide) {
      const mesh = part.slide.mesh ?? part.meshes[0];
      if (!part.slide.basePos) part.slide.basePos = mesh.position.clone();
      // always settle a solved slide fully open (drag, restore, or programmatic)
      const from = part.slide.progress ?? 0;
      if (instant || from >= 1) {
        mesh.position.copy(part.slide.basePos).addScaledVector(part.slide.axis, part.slide.dist);
      } else {
        tween({ dur: 500, ease: easeOut, step: (k) => {
          const p = from + (1 - from) * k;
          mesh.position.copy(part.slide.basePos).addScaledVector(part.slide.axis, part.slide.dist * p);
        } });
      }
      part.slide.progress = 1;
    }
    if (node.kind === 'dial' && part.dial) {
      node.code.forEach((v, i) => {
        part.dial.meshes[i].rotation[part.dial.axis] = -v * STEP;
      });
      this.dialValues.set(node.id, [...node.code]);
    }
    if (node.type === 'item' && instant && part.meshes?.[0]) part.meshes[0].visible = false;
    part.onSolved?.(instant);
  }

  _refreshVisibility() {
    for (const [id, part] of Object.entries(this.built.parts)) {
      if (!part.hiddenUntilAvailable) continue;
      const n = this.graph.node(id);
      const show = this.graph.isAvailable(id) || (this.graph.isDone(id) && n.type !== 'item');
      for (const m of part.meshes ?? []) m.visible = show;
    }
  }

  _refreshEngravings() {
    const k = Math.min(1, this.graph.solvedMechanismCount / 6);
    for (const e of this.built.engravings ?? []) e.setGlow(k * 0.5);
  }

  _persist() {
    this.save.setBox(this.def.id, {
      graph: this.graph.serialize(),
      timeMs: this.elapsedMs,
      hintsUsed: this.hints.used,
    });
  }

  async _finish() {
    const timeMs = this.elapsedMs;
    const hintsUsed = this.hints.used;
    this.save.setBox(this.def.id, { completed: true, timeMs, hintsUsed, graph: this.graph.serialize() });
    this.audio.playFullSong();
    await this.rig.easeTo({ theta: 0.35, phi: 1.05, radius: this.rig.maxRadius * 0.62, target: this.built.center.clone() }, 1400);
    await this.built.open();
    this.onComplete({ def: this.def, timeMs, hintsUsed });
  }

  update(dt, now) {
    // viewpoint alignment: only while free-orbiting
    if (!this.cardOpen && !this.finished) {
      const dir = this.rig.viewDir(this._tmp);
      for (const [id, det] of this.detectors) {
        if (det.locked || !this.graph.isAvailable(id)) continue;
        const part = this.built.parts[id];
        const c = det.closeness([dir.x, dir.y, dir.z]);
        part?.align?.glow?.forEach((e) => e.setGlow(c));
        const st = det.update([dir.x, dir.y, dir.z], now);
        this.ui.alignProgress(st === 'holding' ? det.progress(now) : 0, c > 0.01);
        if (st === 'locked') {
          part?.align?.glow?.forEach((e) => e.setGlow(1));
          this.ui.alignProgress(0, false);
          this._doNode(this.graph.node(id));
        }
      }
    }
    this.built.update?.(dt, this.graph);
  }
}

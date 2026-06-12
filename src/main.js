// Boot + scene flow: title -> shelf -> box -> story -> shelf.
import * as THREE from 'three';
import { Stage, isMobile } from './engine/stage.js';
import { CameraRig } from './engine/cameraRig.js';
import { BoxRuntime } from './engine/boxRuntime.js';
import { updateTweens } from './engine/tween.js';
import { AudioEngine } from './audio/audio.js';
import { SaveStore } from './core/save.js';
import { UI } from './ui/ui.js';
import { buildShelf } from './ui/shelf.js';
import { buildMusicBox } from './boxes/musicbox.js';
import { buildOrrery } from './boxes/orrery.js';
import { buildNavigator } from './boxes/navigator.js';
import { tryImageURL } from './assets.js';
import musicbox from './boxes/graphs/musicbox.json';
import orrery from './boxes/graphs/orrery.json';
import navigator_ from './boxes/graphs/navigator.json';

const DEFS = [musicbox, orrery, navigator_];
const BUILDERS = { musicbox: buildMusicBox, orrery: buildOrrery, navigator: buildNavigator };

// Feel variants (hidden ` panel): A languid, B precise, C atmospheric.
const VARIANTS = {
  A: { damping: 1.7, rotateSpeed: 0.9, zoomSpeed: 0.75, dust: 260, bokeh: !isMobile, aperture: 0.00045, maxblur: 0.0075, roomTone: 0.05, easeScale: 1.3 },
  B: { damping: 6.5, rotateSpeed: 1.15, zoomSpeed: 1.5, dust: 170, bokeh: !isMobile, aperture: 0.00028, maxblur: 0.005, roomTone: 0.035, easeScale: 0.6 },
  C: { damping: 2.6, rotateSpeed: 1.0, zoomSpeed: 0.9, dust: 400, bokeh: true, aperture: 0.0008, maxblur: 0.011, roomTone: 0.12, easeScale: 1.1 },
};

const stage = new Stage(document.getElementById('stage'));
const rig = new CameraRig(stage.camera, stage.renderer.domElement);
const audio = new AudioEngine();
const save = new SaveStore();
const ui = new UI();

let state = 'title'; // 'title' | 'shelf' | 'box'
let runtime = null;
let shelf = null;
let raf = null;

function applyVariant(key) {
  const v = VARIANTS[key] ?? VARIANTS.A;
  rig.damping = v.damping;
  rig.rotateSpeed = v.rotateSpeed;
  rig.zoomSpeed = v.zoomSpeed;
  stage.setDust(v.dust);
  stage.bokeh.enabled = v.bokeh;
  stage.bokeh.uniforms.aperture.value = v.aperture;
  stage.bokeh.uniforms.maxblur.value = v.maxblur;
  audio.setRoomTone(v.roomTone);
  save.setSetting('variant', key);
  document.querySelectorAll('#feel-panel input').forEach((r) => (r.checked = r.value === key));
}

function enterShelf() {
  runtime?.dispose();
  runtime = null;
  state = 'shelf';
  shelf = buildShelf(DEFS, BUILDERS, save);
  stage.setWorld(shelf.group);
  ui.setMode('shelf');
  ui.setBoxTitle('The Clockmaker’s Shelf');
  audio.stopTune();
  rig.minRadius = 2.2;
  rig.maxRadius = 6.5;
  rig.target.set(0, 0.8, 0);
  rig.theta = 0;
  rig.phi = 1.25;
  rig.radius = 6.0;
  rig.easeTo({ theta: 0.0, phi: 1.18, radius: 4.4, target: new THREE.Vector3(0, 0.8, 0) }, 1600);
}

function enterBox(id) {
  const def = DEFS.find((d) => d.id === id);
  state = 'box';
  shelf = null;
  const built = BUILDERS[id]();
  stage.setWorld(built.group);
  ui.setMode('box');
  ui.setBoxTitle(def.title);
  rig.minRadius = 1.3;
  rig.maxRadius = 5.5;
  rig.target.copy(built.center);
  rig.theta = 0.4;
  rig.phi = 1.5;
  rig.radius = 5.2;
  runtime = new BoxRuntime({
    def, built, stage, rig, ui, audio, save,
    onComplete: (stats) => {
      ui.showStoryCard(def, () => {
        ui.showCompletionCard(stats, () => enterShelf());
      });
    },
  });
  audio.startTune(def.seed, Math.min(5, runtime.graph.solvedMechanismCount));
  rig.easeTo({ theta: 0.5, phi: 1.12, radius: 3.0, target: built.center.clone() }, 1800);
}

// shelf tap -> open a box
const raycaster = new THREE.Raycaster();
stage.renderer.domElement.addEventListener('pointerup', (e) => {
  if (state !== 'shelf' || rig.dragDistance > 9) return;
  const el = stage.renderer.domElement;
  const p = new THREE.Vector2((e.clientX / el.clientWidth) * 2 - 1, -(e.clientY / el.clientHeight) * 2 + 1);
  raycaster.setFromCamera(p, stage.camera);
  const hits = raycaster.intersectObjects([stage.world], true);
  for (const h of hits) {
    let o = h.object;
    while (o) {
      if (o.userData.boxId) return enterBox(o.userData.boxId);
      o = o.parent;
    }
  }
});

// ---- chrome wiring ----
document.getElementById('btn-begin').addEventListener('click', async () => {
  await audio.start();
  audio.muted = !!save.settings.muted;
  applyVariant(save.settings.variant ?? 'A');
  const t = document.getElementById('title-screen');
  t.style.opacity = '0';
  setTimeout(() => t.classList.add('hidden'), 1200);
  enterShelf();
});
tryImageURL('title-hero.png').then((url) => {
  if (url) {
    const img = document.getElementById('title-hero');
    img.src = url;
    img.classList.remove('hidden');
  }
});

document.getElementById('btn-shelf').addEventListener('click', () => enterShelf());
const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  audio.muted = !audio.muted;
  save.setSetting('muted', audio.muted);
  muteBtn.textContent = audio.muted ? '∅' : '♪';
});
document.getElementById('hint-fab').addEventListener('click', () => runtime?.requestHint());

// hidden feel panel: backtick on desktop, triple-tap top-left corner on touch
const feelPanel = document.getElementById('feel-panel');
window.addEventListener('keydown', (e) => {
  if (e.key === '`') feelPanel.classList.toggle('hidden');
});
let cornerTaps = [];
window.addEventListener('pointerdown', (e) => {
  if (e.clientX < 70 && e.clientY < 70) {
    const now = performance.now();
    cornerTaps = cornerTaps.filter((t) => now - t < 700);
    cornerTaps.push(now);
    if (cornerTaps.length >= 3) {
      feelPanel.classList.toggle('hidden');
      cornerTaps = [];
    }
  }
});
feelPanel.addEventListener('change', (e) => applyVariant(e.target.value));

// ---- frame loop ----
let last = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
// debug/verification handle (also used by the automated smoke test)
window.__curio = {
  fps: 0,
  enterBox,
  enterShelf,
  rig,
  stage,
  get runtime() {
    return runtime;
  },
};
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 1) {
    window.__curio.fps = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0;
    fpsFrames = 0;
  }
  rig.update(dt);
  updateTweens(dt * 1000);
  if (state === 'box') runtime?.update(dt, now);
  if (state === 'shelf') shelf?.update(dt);
  stage.render(dt, rig.radius);
}
raf = requestAnimationFrame(frame);

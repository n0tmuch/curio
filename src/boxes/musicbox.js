// The Music Box — walnut case, brass fittings, a glass window onto the pinned
// drum, split-rose alignment engraving across lid-top and body-front.
import * as THREE from 'three';
import {
  caseGeometry, woodMaterial, brassMaterial, silverMaterial, glassMaterial,
  engravingPlane, ink, digitStripTexture, scrollworkDraw,
} from '../engine/materials.js';
import { trySwapTexture } from '../assets.js';
import { tween, easeInOut, easeOut } from '../engine/tween.js';

const shadow = (m) => {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

function roseHalf(top) {
  return (g, s) => {
    ink(g, 5);
    const cx = s / 2;
    const cy = top ? s * 0.95 : s * 0.05; // halves meet at the shared edge
    for (let p = 0; p < 7; p++) {
      const a0 = (p / 7) * Math.PI * 2;
      g.beginPath();
      for (let t = 0; t <= 1.001; t += 0.06) {
        const a = a0 + t * 2.4;
        const r = s * 0.4 * Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.cos(a0));
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * (top ? -1 : 1);
        t === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    g.beginPath();
    g.arc(cx, cy, s * 0.06, 0, Math.PI * 2);
    g.stroke();
  };
}

export function buildMusicBox() {
  const group = new THREE.Group();
  const parts = {};
  const engravings = [];
  const reg = (id, spec) => {
    parts[id] = spec;
    for (const m of spec.meshes ?? []) m.traverse((o) => (o.userData.nodeId = id));
  };

  const wood = woodMaterial({ base: '#52371f', dark: '#33200f' });
  const brass = brassMaterial();
  const W = 1.5, H = 0.8, D = 1.0;

  // body + lid
  const body = shadow(new THREE.Mesh(caseGeometry(W, H, D, 0.04), wood));
  group.add(body);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, H, -D / 2);
  group.add(lidPivot);
  const lid = shadow(new THREE.Mesh(caseGeometry(W + 0.06, 0.16, D + 0.05, 0.035), wood.clone()));
  lid.position.set(0, 0, D / 2);
  lidPivot.add(lid);

  // brass trim
  const trim = shadow(new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.035, D + 0.02), brass));
  trim.position.y = 0.05;
  group.add(trim);

  // warm interior glow, revealed when the lid opens
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 0.85, D * 0.8),
    new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0 })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = H - 0.02;
  group.add(glow);

  // side decorative engraved panels (hot-swappable decals)
  for (const sx of [-1, 1]) {
    const e = engravingPlane(0.8, 0.5, scrollworkDraw(sx > 0 ? 0 : 1));
    e.mesh.rotation.y = (sx * Math.PI) / 2;
    e.mesh.position.set(sx * (W / 2 + 0.002), H * 0.55, 0);
    group.add(e.mesh);
    engravings.push(e);
    trySwapTexture('musicbox-panel.png', e.mat, { emissive: true });
  }

  // ---- lid engraving (clue): monogram on lid top
  const mono = engravingPlane(0.34, 0.34, (g, s) => {
    ink(g, 6);
    g.font = `italic ${s * 0.42}px Georgia`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('A.V.', s / 2, s / 2);
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
    g.stroke();
  });
  mono.mesh.rotation.x = -Math.PI / 2;
  mono.mesh.position.set(0.42, 0.165, D / 2 - 0.28);
  lidPivot.add(mono.mesh);
  engravings.push(mono);
  reg('lid_engraving', { meshes: [mono.mesh], view: { theta: 0.25, phi: 0.55, radius: 2.0 } });

  // ---- split rose: half on lid top (front edge), half on body front (top edge)
  const roseTop = engravingPlane(0.5, 0.25, roseHalf(true));
  roseTop.mesh.rotation.x = -Math.PI / 2;
  roseTop.mesh.position.set(-0.35, 0.165, D / 2 - 0.13);
  lidPivot.add(roseTop.mesh);
  const roseFront = engravingPlane(0.5, 0.25, roseHalf(false));
  roseFront.mesh.position.set(-0.35, H - 0.14, D / 2 + 0.003);
  group.add(roseFront.mesh);
  reg('split_rose', { meshes: [roseTop.mesh, roseFront.mesh], align: { glow: [roseTop, roseFront] } });

  // ---- glass viewing case + pinned drum, mounted proud of the front face
  // (the body mesh is solid, so anything sunk into it would be occluded)
  const caseGroup = new THREE.Group();
  caseGroup.position.set(0.1, 0.58, D / 2);
  const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), new THREE.MeshStandardMaterial({ color: 0x0a0705 }));
  backPlate.position.z = 0.002;
  caseGroup.add(backPlate);
  for (const [w, h, x, y] of [[0.5, 0.025, 0, 0.112], [0.5, 0.025, 0, -0.112], [0.025, 0.25, -0.24, 0], [0.025, 0.25, 0.24, 0]]) {
    const wall = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.13), brass));
    wall.position.set(x, y, 0.065);
    caseGroup.add(wall);
  }
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), glassMaterial());
  win.position.z = 0.128;
  caseGroup.add(win);

  const drumGroup = new THREE.Group();
  drumGroup.position.set(0, 0, 0.065);
  const drum = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 24), brass.clone()));
  drum.rotation.z = Math.PI / 2;
  drumGroup.add(drum);
  // pins in groups of 3, 1, 4 — the dial code, readable through the glass
  const pinGeo = new THREE.SphereGeometry(0.007, 6, 6);
  const pinMat = silverMaterial();
  const groupsOf = [3, 1, 4];
  let pi = 0;
  groupsOf.forEach((count, gi) => {
    for (let i = 0; i < count; i++) {
      const a = (pi / 9) * Math.PI * 1.6;
      const x = -0.13 + gi * 0.12 + i * 0.024;
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(x, Math.sin(a) * 0.055, Math.cos(a) * 0.055);
      drumGroup.add(pin);
      pi++;
    }
  });
  caseGroup.add(drumGroup);
  group.add(caseGroup);
  reg('drum_pins', { meshes: [caseGroup], view: { theta: 0.08, phi: 1.32, radius: 1.55 } });

  // ---- winding socket (apply: winding_key)
  const socketRing = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 24), brass));
  socketRing.position.set(0.52, 0.3, D / 2 + 0.01);
  const socketHole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 4), new THREE.MeshStandardMaterial({ color: 0x080604 }));
  socketHole.rotation.x = Math.PI / 2;
  socketHole.position.set(0.52, 0.3, D / 2);
  group.add(socketRing, socketHole);
  const keyInSocket = new THREE.Group();
  {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 10), brass);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.08;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), brass);
    bow.position.z = 0.17;
    keyInSocket.add(shaft, bow);
  }
  keyInSocket.position.set(0.52, 0.3, D / 2);
  keyInSocket.visible = false;
  group.add(keyInSocket);
  reg('winding_socket', {
    meshes: [socketRing, socketHole],
    onSolved: (instant) => {
      keyInSocket.visible = true;
      if (!instant) {
        tween({ dur: 900, ease: easeInOut, step: (k) => (keyInSocket.rotation.z = k * Math.PI * 4) });
      }
    },
  });

  // ---- brass dial housing proud of the face, flap sliding over it
  const housing = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.16), brass.clone()));
  housing.position.set(-0.35, 0.3, D / 2);
  group.add(housing);
  const housingFace = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), new THREE.MeshStandardMaterial({ color: 0x140d07 }));
  housingFace.position.set(-0.35, 0.3, D / 2 + 0.081);
  group.add(housingFace);

  const dialStrip = digitStripTexture();
  const dialMeshes = [];
  for (let i = 0; i < 3; i++) {
    const dgeo = new THREE.CylinderGeometry(0.062, 0.062, 0.05, 24);
    dgeo.rotateZ(Math.PI / 2); // axis along x — a wheel facing the player
    const dmat = new THREE.MeshStandardMaterial({ map: dialStrip, roughness: 0.4, metalness: 0.75 });
    const dial = shadow(new THREE.Mesh(dgeo, dmat));
    dial.position.set(-0.49 + i * 0.14, 0.3, D / 2 + 0.05);
    group.add(dial);
    dialMeshes.push(dial);
  }
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.03, 4), brass);
  marker.rotation.x = Math.PI;
  marker.position.set(-0.35, 0.45, D / 2 + 0.11);
  group.add(marker);
  reg('tumbler_dials', { meshes: dialMeshes, dial: { meshes: dialMeshes, axis: 'x' } });

  const flap = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.33, 0.02), brass.clone()));
  flap.position.set(-0.35, 0.3, D / 2 + 0.125);
  group.add(flap);
  reg('front_flap', { meshes: [flap], slide: { mesh: flap, axis: new THREE.Vector3(0, -1, 0), dist: 0.26 } });

  // ---- crank tray pops out under the dials when they open
  const tray = new THREE.Group();
  const trayBed = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.18), wood.clone()));
  tray.add(trayBed);
  const crank = new THREE.Group();
  {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 10), silverMaterial());
    rod.rotation.z = Math.PI / 2;
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 10), silverMaterial());
    elbow.position.set(0.1, 0.035, 0);
    crank.add(rod, elbow);
  }
  crank.position.y = 0.05;
  tray.add(crank);
  tray.position.set(-0.58, 0.1, D / 2 - 0.08);
  group.add(tray);
  reg('silver_crank', { meshes: [crank], hiddenUntilAvailable: true });
  parts.tumbler_dials.onSolved = (instant) => {
    const z0 = tray.position.z;
    if (instant) tray.position.z = z0 + 0.26;
    else tween({ dur: 700, ease: easeOut, step: (k) => (tray.position.z = z0 + k * 0.26) });
  };

  // ---- right side sliding panel hiding the winding key
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x0d0805 }));
  cavity.rotation.y = Math.PI / 2;
  cavity.position.set(W / 2 + 0.001, 0.45, 0.1);
  group.add(cavity);
  const key = new THREE.Group();
  {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), brass);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 8, 20), brass);
    bow.position.y = 0.09;
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.012), brass);
    bit.position.y = -0.06;
    key.add(shaft, bow, bit);
  }
  key.position.set(W / 2 + 0.035, 0.45, 0.1);
  key.rotation.z = 0.3;
  key.visible = false;
  group.add(key);
  reg('winding_key', { meshes: [key], hiddenUntilAvailable: true });

  const sidePanel = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.4, 0.5), wood.clone()));
  sidePanel.position.set(W / 2 + 0.005, 0.45, 0.1);
  group.add(sidePanel);
  reg('side_panel', { meshes: [sidePanel], slide: { mesh: sidePanel, axis: new THREE.Vector3(0, 0, -1), dist: 0.44 } });

  // ---- secret drawer under the rose (opens on alignment)
  const drawer = new THREE.Group();
  const drawerBox = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.3), wood.clone()));
  drawer.add(drawerBox);
  const grip = new THREE.Group();
  {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x16100c, roughness: 0.35 }));
    handle.rotation.z = Math.PI / 2;
    handle.position.y = 0.06;
    grip.add(handle);
  }
  drawer.add(grip);
  drawer.position.set(-0.15, 0.13, 0.36);
  group.add(drawer);
  reg('ebony_grip', { meshes: [grip], hiddenUntilAvailable: true });
  parts.split_rose.onSolved = (instant) => {
    const z0 = 0.36;
    if (instant) drawer.position.z = z0 + 0.3;
    else tween({ dur: 800, ease: easeOut, step: (k) => (drawer.position.z = z0 + k * 0.3) });
  };

  // ---- hex crank port on the lid edge (final open)
  const port = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), brass.clone()));
  port.rotation.x = Math.PI / 2;
  port.position.set(0.55, 0.06, D / 2 + 0.53); // proud of the lid's front face
  lidPivot.add(port);
  reg('final_winder', { meshes: [port] });

  // combine has no scene mesh; register for completeness
  reg('crank_assembly', { meshes: [] });

  let openT = 0;
  return {
    group,
    center: new THREE.Vector3(0, 0.45, 0),
    parts,
    engravings,
    update(dt, graph) {
      if (graph?.isDone('winding_socket')) drumGroup.rotation.x += dt * (0.5 + openT * 4);
    },
    open() {
      return tween({
        dur: 2400,
        ease: easeInOut,
        step: (k) => {
          openT = k;
          lidPivot.rotation.x = -k * 1.75;
          glow.material.opacity = k * 0.85;
          glow.position.y = H - 0.02 + k * 0.1;
        },
      });
    },
  };
}

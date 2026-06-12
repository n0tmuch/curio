// The Navigator's Chest — dark oak sea chest with a domed lid, sextant drums,
// a binnacle waiting for its needle, and rigging engravings that assemble
// into a ship from the needle's bearing.
import * as THREE from 'three';
import {
  caseGeometry, woodMaterial, brassMaterial, silverMaterial, glassMaterial, ironMaterial,
  engravingPlane, ink, digitStripTexture, scrollworkDraw,
} from '../engine/materials.js';
import { trySwapTexture } from '../assets.js';
import { tween, easeInOut, easeOut } from '../engine/tween.js';

const shadow = (m) => {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

function riggingHalf(left) {
  return (g, s) => {
    ink(g, 4);
    // hull or sails half of a ship, split across two surfaces
    g.beginPath();
    if (left) {
      // hull + waterline
      g.moveTo(s * 0.1, s * 0.55);
      g.quadraticCurveTo(s * 0.5, s * 0.8, s * 0.9, s * 0.5);
      g.lineTo(s * 0.82, s * 0.35);
      g.lineTo(s * 0.16, s * 0.35);
      g.closePath();
      g.stroke();
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(s * (0.2 + i * 0.18), s * 0.35);
        g.lineTo(s * (0.2 + i * 0.18), s * 0.5);
        g.stroke();
      }
    } else {
      // masts + sails
      for (const [x, h] of [[0.3, 0.9], [0.55, 1.0], [0.78, 0.75]]) {
        g.beginPath();
        g.moveTo(s * x, s);
        g.lineTo(s * x, s * (1 - h * 0.8));
        g.stroke();
        g.beginPath();
        g.moveTo(s * x, s * (1 - h * 0.75));
        g.quadraticCurveTo(s * (x - 0.14), s * (1 - h * 0.35), s * x, s * (1 - h * 0.05));
        g.quadraticCurveTo(s * (x + 0.1), s * (1 - h * 0.4), s * x, s * (1 - h * 0.75));
        g.stroke();
      }
    }
  };
}

export function buildNavigator() {
  const group = new THREE.Group();
  const parts = {};
  const engravings = [];
  const reg = (id, spec) => {
    parts[id] = spec;
    for (const m of spec.meshes ?? []) m.traverse((o) => (o.userData.nodeId = id));
  };

  const oak = woodMaterial({ base: '#41301d', dark: '#251a0d' });
  const brass = brassMaterial();
  const W = 1.4, H = 0.62, D = 0.9;

  // body
  const body = shadow(new THREE.Mesh(caseGeometry(W, H, D, 0.045), oak));
  group.add(body);

  // brass corner caps + straps
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cap = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), brass));
      cap.position.set(sx * (W / 2 - 0.03), 0.1, sz * (D / 2 - 0.03));
      group.add(cap);
    }
    const strap = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.06, H, 0.015), brass));
    strap.position.set(sx * 0.36, H / 2, D / 2 + 0.005);
    group.add(strap);
  }

  // domed lid in a back-hinged pivot
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, H, -D / 2);
  group.add(lidPivot);
  const domeGeo = new THREE.CylinderGeometry(D / 2, D / 2, W, 26, 1, false, 0, Math.PI);
  domeGeo.rotateZ(Math.PI / 2);
  domeGeo.rotateY(Math.PI / 2);
  const dome = shadow(new THREE.Mesh(domeGeo, oak.clone()));
  dome.position.set(0, 0, D / 2);
  lidPivot.add(dome);
  const domeCapL = shadow(new THREE.Mesh(new THREE.CircleGeometry(D / 2, 26, 0, Math.PI), oak.clone()));
  domeCapL.rotation.y = -Math.PI / 2;
  domeCapL.position.set(-W / 2, 0, D / 2);
  const domeCapR = domeCapL.clone();
  domeCapR.rotation.y = Math.PI / 2;
  domeCapR.position.x = W / 2;
  lidPivot.add(domeCapL, domeCapR);

  // interior glow (the unsent letter)
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 0.8, D * 0.7),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0 })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = H - 0.04;
  group.add(glow);

  // ---- brass nameplate (clue)
  const plate = engravingPlane(0.5, 0.14, (g, s) => {
    ink(g, 2.5);
    g.strokeRect(s * 0.04, s * 0.38, s * 0.92, s * 0.26);
    g.font = `${s * 0.09}px Georgia`;
    g.textAlign = 'center';
    g.fillText('M E R I D I A N', s / 2, s * 0.55);
  });
  plate.mesh.position.set(0, H - 0.12, D / 2 + 0.004);
  group.add(plate.mesh);
  engravings.push(plate);
  reg('brass_plate', { meshes: [plate.mesh], view: { theta: 0, phi: 1.25, radius: 1.6 } });

  // ---- scrimshaw lid inlay (clue: 47°)
  const scrim = engravingPlane(0.6, 0.34, (g, s) => {
    ink(g, 3);
    g.beginPath();
    g.moveTo(0, s * 0.6);
    g.bezierCurveTo(s * 0.3, s * 0.45, s * 0.55, s * 0.75, s, s * 0.5);
    g.stroke();
    g.setLineDash([8, 7]);
    g.beginPath();
    g.moveTo(0, s * 0.32);
    g.lineTo(s, s * 0.32);
    g.stroke();
    g.setLineDash([]);
    g.font = `${s * 0.11}px Georgia`;
    g.fillText('47°', s * 0.78, s * 0.24);
  });
  // tangent to the dome: point at 40° from vertical on the front slope
  scrim.mesh.rotation.x = -0.873;
  scrim.mesh.position.set(0.28, 0.35, 0.157);
  lidPivot.add(scrim.mesh);
  engravings.push(scrim);
  trySwapTexture('navigator-panel.png', scrim.mat, { emissive: true });
  reg('latitude_marks', { meshes: [scrim.mesh], view: { theta: 0.3, phi: 0.55, radius: 1.8 } });

  // ---- keel trim slide + cavity (needle item, knot clue)
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.09), new THREE.MeshStandardMaterial({ color: 0x0c0805 }));
  cavity.position.set(0, 0.09, D / 2 + 0.001);
  group.add(cavity);

  const needle = new THREE.Group();
  {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.16, 4), new THREE.MeshStandardMaterial({ color: 0x35455c, metalness: 0.9, roughness: 0.3 }));
    blade.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), silverMaterial());
    needle.add(blade, cap);
  }
  needle.position.set(0.28, 0.09, D / 2 + 0.018);
  needle.visible = false;
  group.add(needle);
  reg('compass_needle', { meshes: [needle], hiddenUntilAvailable: true });

  const cord = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.022, 0.007, 30, 6), new THREE.MeshStandardMaterial({ color: 0x9c8458, roughness: 0.9 }));
    knot.position.set(0.42 + i * 0.07, 0.09, D / 2 + 0.018);
    cord.add(knot);
  }
  cord.visible = false;
  group.add(cord);
  reg('knot_count', { meshes: [cord], hiddenUntilAvailable: true, view: { theta: 0.15, phi: 1.4, radius: 1.3 } });

  const keel = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.04), oak.clone()));
  keel.position.set(0, 0.09, D / 2 + 0.012);
  group.add(keel);
  reg('keel_panel', {
    meshes: [keel],
    slide: { mesh: keel, axis: new THREE.Vector3(-1, 0, 0), dist: 0.42 },
    onSolved: () => {
      needle.visible = true;
      cord.visible = true;
    },
  });

  // ---- sextant drums (dial, code 4-7-5)
  const housing = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.06), brass.clone()));
  housing.position.set(0, 0.38, D / 2 + 0.01);
  group.add(housing);
  const strip = digitStripTexture();
  const drums = [];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 24);
    geo.rotateZ(Math.PI / 2);
    const drum = shadow(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: strip, roughness: 0.4, metalness: 0.7 })));
    drum.position.set(-0.16 + i * 0.16, 0.38, D / 2 + 0.025);
    group.add(drum);
    drums.push(drum);
  }
  reg('sextant_dials', { meshes: drums, dial: { meshes: drums, axis: 'x' } });

  // ---- lodestone bay
  const bayDoor = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.02), brass.clone()));
  bayDoor.position.set(0.45, 0.42, D / 2 + 0.012);
  group.add(bayDoor);
  const lode = new THREE.Group();
  {
    const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 1), ironMaterial({ roughness: 0.8 }));
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.006, 8, 18), brass);
    cage.rotation.x = Math.PI / 2;
    lode.add(stone, cage);
  }
  lode.position.set(0.45, 0.42, D / 2 + 0.02);
  lode.visible = false;
  group.add(lode);
  reg('lodestone', { meshes: [lode], hiddenUntilAvailable: true });
  parts.sextant_dials.onSolved = (instant) => {
    const y0 = bayDoor.position.y;
    if (instant) bayDoor.position.y = y0 + 0.13;
    else tween({ dur: 600, ease: easeOut, step: (k) => (bayDoor.position.y = y0 + k * 0.13) });
  };

  // ---- binnacle on the lid (apply trued needle)
  const binGroup = new THREE.Group();
  const binBase = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 20), brass));
  const binDome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), glassMaterial());
  binDome.position.y = 0.025;
  const pivotPin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 8), silverMaterial());
  pivotPin.position.y = 0.05;
  binGroup.add(binBase, binDome, pivotPin);
  binGroup.position.set(-0.35, 0.33, D / 2 - 0.28);
  lidPivot.add(binGroup);
  const liveNeedle = new THREE.Group();
  {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.17, 4), new THREE.MeshStandardMaterial({ color: 0x35455c, metalness: 0.9, roughness: 0.3, emissive: 0x223344, emissiveIntensity: 0.4 }));
    blade.rotation.z = -Math.PI / 2;
    blade.position.x = 0.05;
    liveNeedle.add(blade);
  }
  liveNeedle.position.y = 0.07;
  liveNeedle.visible = false;
  binGroup.add(liveNeedle);
  reg('binnacle', {
    meshes: [binGroup],
    onSolved: (instant) => {
      liveNeedle.visible = true;
      needleSettling = instant ? 0 : 3.2;
    },
  });

  // ---- rigging engravings (alignment): hull on body front-left, sails on lid
  const hullEngr = engravingPlane(0.45, 0.3, riggingHalf(true));
  hullEngr.mesh.position.set(-0.42, 0.32, D / 2 + 0.004);
  group.add(hullEngr.mesh);
  const sailEngr = engravingPlane(0.45, 0.3, riggingHalf(false));
  // tangent to the dome at 45° on the front slope
  sailEngr.mesh.rotation.x = -0.785;
  sailEngr.mesh.position.set(-0.42, 0.323, 0.128);
  lidPivot.add(sailEngr.mesh);
  reg('rose_bearing', { meshes: [], align: { glow: [hullEngr, sailEngr] } });

  // ---- hasp (final open)
  const hasp = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.025), brass.clone()));
  hasp.position.set(0, H - 0.04, D / 2 + 0.02);
  group.add(hasp);
  reg('chest_lock', { meshes: [hasp] });
  parts.rose_bearing.onSolved = (instant) => {
    const r0 = hasp.rotation.x;
    if (instant) hasp.rotation.x = r0 - 0.5;
    else tween({ dur: 500, ease: easeOut, step: (k) => (hasp.rotation.x = r0 - k * 0.5) });
  };

  reg('true_compass', { meshes: [] });

  // needle bearing matches the alignment target's azimuth
  const bearing = Math.atan2(-0.8, 0.55);
  let needleSettling = 0;
  let needleT = 0;

  return {
    group,
    center: new THREE.Vector3(0, 0.5, 0),
    parts,
    engravings,
    update(dt, graph) {
      if (liveNeedle.visible && needleSettling > 0) {
        needleSettling = Math.max(0, needleSettling - dt);
        needleT += dt;
        const wobble = Math.sin(needleT * 9) * needleSettling * 0.5;
        liveNeedle.rotation.y = bearing + wobble;
      } else if (liveNeedle.visible) {
        liveNeedle.rotation.y = bearing + Math.sin(needleT) * 0.01;
        needleT += dt;
      }
    },
    open() {
      return tween({
        dur: 2400,
        ease: easeInOut,
        step: (k) => {
          lidPivot.rotation.x = -k * 1.5;
          glow.material.opacity = k * 0.9;
        },
      });
    },
  };
}

// The Orrery — brass planetary engine on a drum base. Rings are the code
// dials; the stopped arms form a constellation from one viewpoint; the
// seventh armature's claw waits for its planet.
import * as THREE from 'three';
import {
  woodMaterial, brassMaterial, silverMaterial, glassMaterial, ironMaterial,
  engravingPlane, ink, scrollworkDraw,
} from '../engine/materials.js';
import { trySwapTexture } from '../assets.js';
import { tween, easeInOut, easeOut } from '../engine/tween.js';

const shadow = (m) => {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// arms stop at these azimuths once the rings are set — the constellation
const STOP_ANGLES = [0.3, 1.05, 1.7, 2.6, 3.6, 4.5, 5.5];

export function buildOrrery() {
  const group = new THREE.Group();
  const parts = {};
  const engravings = [];
  const reg = (id, spec) => {
    parts[id] = spec;
    for (const m of spec.meshes ?? []) m.traverse((o) => (o.userData.nodeId = id));
  };

  const brass = brassMaterial();
  const darkBrass = brassMaterial({ color: 0x77602e, roughness: 0.45 });
  const wood = woodMaterial({ base: '#3d2c1a', dark: '#241808' });

  // ---- base: wood drum with brass top plate
  const basePts = [];
  basePts.push(new THREE.Vector2(0.0, 0));
  basePts.push(new THREE.Vector2(0.78, 0));
  basePts.push(new THREE.Vector2(0.8, 0.05));
  basePts.push(new THREE.Vector2(0.72, 0.1));
  basePts.push(new THREE.Vector2(0.7, 0.2));
  basePts.push(new THREE.Vector2(0.6, 0.24));
  basePts.push(new THREE.Vector2(0.0, 0.25));
  const base = shadow(new THREE.Mesh(new THREE.LatheGeometry(basePts, 40), wood));
  group.add(base);
  const plate = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.025, 40), brass));
  plate.position.y = 0.255;
  group.add(plate);

  // tick ring engraved on the plate (read the ring pointers against it)
  const ticks = engravingPlane(1.16, 1.16, (g, s) => {
    ink(g, 3);
    for (let d = 0; d < 10; d++) {
      const a = (d / 10) * Math.PI * 2 - Math.PI / 2;
      const r0 = s * 0.43, r1 = s * 0.48;
      g.beginPath();
      g.moveTo(s / 2 + Math.cos(a) * r0, s / 2 + Math.sin(a) * r0);
      g.lineTo(s / 2 + Math.cos(a) * r1, s / 2 + Math.sin(a) * r1);
      g.stroke();
      g.font = `${s * 0.05}px Georgia`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(d), s / 2 + Math.cos(a) * s * 0.39, s / 2 + Math.sin(a) * s * 0.39);
    }
  });
  ticks.mesh.rotation.x = -Math.PI / 2;
  ticks.mesh.position.y = 0.27;
  group.add(ticks.mesh);
  engravings.push(ticks);

  // ---- plaque (clue)
  const plaque = engravingPlane(0.5, 0.16, (g, s) => {
    ink(g, 2);
    g.strokeRect(s * 0.03, s * 0.36, s * 0.94, s * 0.28);
    g.font = `italic ${s * 0.075}px Georgia`;
    g.textAlign = 'center';
    g.fillText('six wanderers you count —', s / 2, s * 0.46);
    g.fillText('but I have heard the seventh', s / 2, s * 0.56);
  });
  plaque.mesh.position.set(0, 0.13, 0.74);
  plaque.mesh.rotation.x = -0.18;
  group.add(plaque.mesh);
  engravings.push(plaque);
  reg('plaque', { meshes: [plaque.mesh], view: { theta: 0, phi: 1.35, radius: 1.7 } });

  // ---- star map on the skirt (clue, seen from low)
  const starmap = engravingPlane(0.6, 0.2, (g, s) => {
    ink(g, 3);
    const pts = [[0.1, 0.7], [0.25, 0.4], [0.45, 0.55], [0.6, 0.25], [0.78, 0.45], [0.9, 0.3]];
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s * 0.9) : g.moveTo(x * s, y * s * 0.9)));
    g.stroke();
    for (const [x, y] of pts) {
      g.beginPath();
      g.arc(x * s, y * s * 0.9, s * 0.018, 0, Math.PI * 2);
      g.fill();
    }
    g.font = `italic ${s * 0.07}px Georgia`;
    g.textAlign = 'center';
    g.fillText('stand east · look down the slope of heaven', s / 2, s * 0.93);
  });
  starmap.mesh.position.set(0.18, 0.06, 0.78);
  starmap.mesh.rotation.x = 0.45; // canted down on the skirt chamfer
  group.add(starmap.mesh);
  engravings.push(starmap);
  trySwapTexture('orrery-panel.png', starmap.mat, { emissive: true });
  reg('underside_map', { meshes: [starmap.mesh], view: { theta: 0.25, phi: 1.58, radius: 2.0 } });

  // ---- base drawer with the lens
  const drawer = new THREE.Group();
  const dFace = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.3), wood.clone()));
  drawer.add(dFace);
  const lens = new THREE.Group();
  {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 10, 24), darkBrass);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), glassMaterial({ opacity: 0.4 }));
    lens.add(rim, disc);
    lens.rotation.x = -Math.PI / 2;
    lens.position.y = 0.07;
  }
  drawer.add(lens);
  drawer.position.set(-0.3, 0.12, 0.5);
  group.add(drawer);
  reg('bronze_lens', { meshes: [lens], hiddenUntilAvailable: true });
  reg('base_drawer', { meshes: [dFace], slide: { mesh: drawer, axis: new THREE.Vector3(0, 0, 1), dist: 0.26 } });

  // ---- column with knops, hatch, crown iris
  const colPts = [
    new THREE.Vector2(0.13, 0), new THREE.Vector2(0.1, 0.06), new THREE.Vector2(0.05, 0.1),
    new THREE.Vector2(0.05, 0.42), new THREE.Vector2(0.08, 0.46), new THREE.Vector2(0.05, 0.5),
    new THREE.Vector2(0.05, 0.82), new THREE.Vector2(0.09, 0.88), new THREE.Vector2(0.03, 0.95),
  ];
  const column = shadow(new THREE.Mesh(new THREE.LatheGeometry(colPts, 26), brass));
  column.position.y = 0.265;
  group.add(column);

  // hatch + jade hemisphere
  const hatch = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.02), darkBrass.clone()));
  hatch.position.set(0, 0.72, 0.055);
  group.add(hatch);
  const halfA = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x4e7a5a, roughness: 0.25 })
  );
  halfA.position.set(0, 0.7, 0.08);
  halfA.visible = false;
  group.add(halfA);
  reg('planet_half_a', { meshes: [halfA], hiddenUntilAvailable: true });

  // crown iris + iron hemisphere
  const crown = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.1, 18), brass.clone()));
  crown.position.y = 1.26;
  group.add(crown);
  const halfB = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    ironMaterial()
  );
  halfB.rotation.x = Math.PI;
  halfB.position.y = 1.33;
  halfB.visible = false;
  group.add(halfB);
  reg('planet_half_b', { meshes: [halfB], hiddenUntilAvailable: true });

  // ---- eyepiece (apply lens)
  const eyeGroup = new THREE.Group();
  const tube = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 18), darkBrass));
  tube.rotation.x = Math.PI / 2 - 0.25;
  eyeGroup.add(tube);
  const fittedLens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 20), glassMaterial({ opacity: 0.45 }));
  fittedLens.position.set(0, 0.027, 0.105);
  fittedLens.rotation.x = -0.25;
  fittedLens.visible = false;
  eyeGroup.add(fittedLens);
  eyeGroup.position.set(0, 0.62, 0.16);
  group.add(eyeGroup);
  const bracket = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), brass));
  bracket.rotation.x = Math.PI / 2;
  bracket.position.set(0, 0.62, 0.07);
  group.add(bracket);
  reg('eyepiece', {
    meshes: [tube],
    onSolved: () => {
      fittedLens.visible = true;
      // once the lens is seated, tapping the eyepiece reads the etchings
      tube.traverse((o) => (o.userData.nodeId = 'etched_orbits'));
    },
  });
  reg('etched_orbits', { meshes: [fittedLens], view: { theta: 0.6, phi: 1.2, radius: 1.5 } });

  // ---- the three rings (code dials, axis y)
  const ringMeshes = [];
  const ringRadii = [0.3, 0.45, 0.6];
  ringRadii.forEach((r, i) => {
    const ringGroup = new THREE.Group();
    const ring = shadow(new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 10, 60), i % 2 ? brass.clone() : darkBrass.clone()));
    ring.rotation.x = Math.PI / 2;
    ringGroup.add(ring);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), silverMaterial());
    bead.position.set(0, 0, r); // pointer bead reads against the tick ring at angle 0 = digit 0
    ringGroup.add(bead);
    // faint etched numeral, only legible "through the lens" (story-wise)
    ringGroup.position.y = 0.34 + i * 0.045;
    group.add(ringGroup);
    ringMeshes.push(ringGroup);
  });
  reg('ring_dials', { meshes: ringMeshes, dial: { meshes: ringMeshes, axis: 'y' } });

  // ---- arms + planets
  const armsGroup = new THREE.Group();
  armsGroup.position.y = 1.05;
  const planetMats = [
    new THREE.MeshStandardMaterial({ color: 0xb46a3c, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0x8a8f9a, roughness: 0.35, metalness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0x5b7c9c, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0xc9b06a, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0x7a5470, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0x99b4a0, roughness: 0.45 }),
  ];
  const armPivots = [];
  const planetGlows = [];
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    const len = 0.22 + i * 0.075;
    const rod = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, len, 8), brass));
    rod.rotation.z = Math.PI / 2;
    rod.position.x = len / 2;
    pivot.add(rod);
    pivot.position.y = -i * 0.035;
    if (i < 6) {
      const mat = planetMats[i].clone();
      mat.emissive = new THREE.Color(0xffc878);
      mat.emissiveIntensity = 0;
      const planet = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.028 + (i % 3) * 0.012, 16, 12), mat));
      planet.position.x = len;
      pivot.add(planet);
      planetGlows.push({ setGlow: (v) => (mat.emissiveIntensity = v * 1.8) });
    } else {
      // the empty claw
      const claw = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 8, 22, Math.PI * 1.4), silverMaterial()));
      claw.position.x = len;
      claw.rotation.x = Math.PI / 2;
      pivot.add(claw);
      reg('empty_armature', { meshes: [claw] });
    }
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    armsGroup.add(pivot);
    armPivots.push(pivot);
  }
  group.add(armsGroup);
  reg('constellation', { meshes: [], align: { glow: planetGlows } });

  // seventh planet, seated by the final apply
  const seventh = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x3a5a48, metalness: 0.5, roughness: 0.3, emissive: 0x2a4a3a, emissiveIntensity: 0 })
  );
  seventh.visible = false;
  armPivots[6].add(seventh);
  seventh.position.x = 0.22 + 6 * 0.075;

  reg('seventh_planet', { meshes: [] });
  parts.empty_armature.onSolved = () => {
    seventh.visible = true;
  };
  parts.ring_dials.onSolved = (instant) => {
    ringsSet = true;
    armPivots.forEach((p, i) => {
      const from = p.rotation.y;
      const to = STOP_ANGLES[i];
      if (instant) p.rotation.y = to;
      else tween({ dur: 1600, ease: easeOut, step: (k) => (p.rotation.y = from + (to - from) * k) });
    });
  };
  parts.eyepiece.onSolved = (instant) => {
    fittedLens.visible = true;
  };
  parts.constellation.onSolved = (instant) => {
    const y0 = crown.position.y;
    if (instant) crown.position.y = y0 + 0.09;
    else tween({ dur: 900, ease: easeOut, step: (k) => (crown.position.y = y0 + k * 0.09) });
  };

  let ringsSet = false;
  let spin = 0;
  return {
    group,
    center: new THREE.Vector3(0, 0.62, 0),
    parts,
    engravings,
    update(dt, graph) {
      if (graph && !graph.isDone('ring_dials')) {
        // idle drift until the rings are set true
        armPivots.forEach((p, i) => (p.rotation.y += dt * 0.05 * (1 + i * 0.13)));
      }
      if (spin > 0) {
        armsGroup.rotation.y += dt * spin;
        ringMeshes.forEach((r, i) => (r.rotation.y += dt * spin * (i % 2 ? -0.4 : 0.4)));
      }
    },
    open() {
      return tween({
        dur: 2600,
        ease: easeInOut,
        step: (k) => {
          spin = k * 1.4;
          seventh.material.emissiveIntensity = k * 1.2;
          planetGlows.forEach((p) => p.setGlow(k));
        },
      });
    },
  };
}

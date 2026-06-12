// The shelf: trophy view and box-select. Each box sits small on a long oak
// plank; opened boxes carry a lit brass plaque.
import * as THREE from 'three';
import { woodMaterial, engravingPlane, ink } from '../engine/materials.js';

export function buildShelf(defs, builders, save) {
  const group = new THREE.Group();

  const plank = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.09, 1.2), woodMaterial({ base: '#46321d', dark: '#2b1d0e' }));
  plank.position.y = 0.45;
  plank.receiveShadow = true;
  plank.castShadow = true;
  group.add(plank);
  for (const sx of [-1, 1]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.9), woodMaterial({ base: '#3a2917', dark: '#241808' }));
    bracket.position.set(sx * 2.0, 0.22, 0);
    bracket.castShadow = true;
    group.add(bracket);
  }

  const subUpdates = [];
  const positions = [-1.45, 0, 1.45];
  defs.forEach((def, i) => {
    const built = builders[def.id]();
    built.group.scale.setScalar(0.42);
    built.group.position.set(positions[i], 0.495, 0);
    built.group.traverse((o) => {
      o.userData.boxId = def.id;
      delete o.userData.nodeId; // shelf taps select the box, not its parts
    });
    group.add(built.group);
    subUpdates.push((dt) => built.update?.(dt, null));

    const done = save.box(def.id)?.completed;
    const label = engravingPlane(0.7, 0.16, (g, s) => {
      ink(g, 2);
      g.font = `${s * 0.085}px Georgia`;
      g.textAlign = 'center';
      g.fillText(def.title.toUpperCase(), s / 2, s * 0.5);
      if (done) {
        g.font = `italic ${s * 0.06}px Georgia`;
        g.fillText('— opened —', s / 2, s * 0.66);
      }
    });
    label.mesh.position.set(positions[i], 0.32, 0.62);
    label.mesh.rotation.x = -0.15;
    label.setGlow(done ? 0.8 : 0.06);
    label.mesh.traverse((o) => (o.userData.boxId = def.id));
    group.add(label.mesh);

    if (done) {
      const halo = new THREE.PointLight(0xffc878, 1.6, 1.6);
      halo.position.set(positions[i], 1.0, 0.3);
      group.add(halo);
    }
  });

  return {
    group,
    update(dt) {
      for (const u of subUpdates) u(dt);
    },
  };
}

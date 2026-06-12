// Shared procedural materials and canvas-texture helpers. All art is drawn
// in code; assets.js may later hot-swap generated images over these.
import * as THREE from 'three';

let _seed = 7;
const rnd = () => {
  // deterministic-ish texture noise; visual only
  _seed = (_seed * 1664525 + 1013904223) >>> 0;
  return _seed / 4294967296;
};

export function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function woodTexture(base = '#5a3d24', dark = '#3a2614', size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(${20 + rnd() * 30}, ${12 + rnd() * 18}, ${6 + rnd() * 10}, ${0.12 + rnd() * 0.22})`;
      g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath();
      let y = rnd() * s;
      g.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) {
        y += (rnd() - 0.5) * 7;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = dark;
    for (let i = 0; i < 8; i++) {
      const x = rnd() * s, y = rnd() * s, r = 2 + rnd() * 5;
      g.globalAlpha = 0.25;
      g.beginPath();
      g.ellipse(x, y, r * 2.6, r, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
  });
}

export function woodMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({
    map: woodTexture(opts.base, opts.dark),
    roughness: 0.62,
    metalness: 0.04,
    ...opts.mat,
  });
}

export function brassMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: 0xb08a44,
    roughness: 0.34,
    metalness: 0.92,
    ...opts,
  });
}

export function silverMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({ color: 0xc8c8d2, roughness: 0.3, metalness: 0.95, ...opts });
}

export function glassMaterial(opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xbfd4d8,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0,
    side: THREE.DoubleSide,
    ...opts,
  });
}

export function ironMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.45, metalness: 0.85, ...opts });
}

/**
 * An engraved decal plane: ink lines drawn by `draw(g, size)` on transparency,
 * applied as map+emissiveMap so solved mechanisms can make the lines glow.
 * Returns { mesh, mat, setGlow(0..1) }.
 */
export function engravingPlane(w, h, draw, { color = 0xffc878, size = 512 } = {}) {
  const tex = canvasTexture(size, draw);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.3,
    transparent: true,
    roughness: 0.5,
    metalness: 0.6,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.renderOrder = 2;
  return {
    mesh,
    mat,
    setGlow(v) {
      mat.emissiveIntensity = 0.3 + v * 2.2;
    },
  };
}

/** Engraving ink helper: warm line style on transparent canvas. */
export function ink(g, width = 3) {
  g.strokeStyle = 'rgba(235, 195, 130, 0.92)';
  g.fillStyle = 'rgba(235, 195, 130, 0.92)';
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
}

/** Repeating engraved scroll-work border pattern (used as side-panel decal). */
export function scrollworkDraw(seedOffset = 0) {
  return (g, s) => {
    ink(g, 2.5);
    g.strokeRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    g.strokeRect(s * 0.075, s * 0.075, s * 0.85, s * 0.85);
    const n = 6;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const cx = s * (0.14 + (i * 0.72) / (n - 1));
        const cy = s * (0.14 + (j * 0.72) / (n - 1));
        const r = s * 0.045;
        g.beginPath();
        const dir = (i + j + seedOffset) % 2 ? 1 : -1;
        for (let a = 0; a < Math.PI * 1.8; a += 0.25) {
          const rr = r * (1 - a / (Math.PI * 2.2));
          const x = cx + Math.cos(a * dir) * rr;
          const y = cy + Math.sin(a * dir) * rr;
          a === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  };
}

/** Number strip texture for dials/drums: digits 0-9 around the circumference. */
export function digitStripTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size / 4;
  const g = c.getContext('2d');
  g.fillStyle = '#2c2113';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#e6c581';
  g.font = `${c.height * 0.62}px Georgia`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 10; d++) {
    g.fillText(String(d), ((d + 0.5) * size) / 10, c.height * 0.54);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Rounded-edge box via extrude bevel; the workhorse for casework.
 *  The bevel EXPANDS the cross-section by bevelSize, so the shape is drawn
 *  smaller by r all round — the finished body spans exactly w × h × d and
 *  parts placed at ±w/2 / ±d/2 sit flush on its surface. */
export function caseGeometry(w0, h, d0, r = 0.03) {
  const w = w0 - 2 * r;
  const d = d0 - 2 * r;
  const shape = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + d - r);
  shape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  shape.lineTo(x + r, y + d);
  shape.quadraticCurveTo(x, y + d, x, y + d - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - r * 2,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, r, 0);
  return geo;
}

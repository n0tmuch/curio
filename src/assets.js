// Generated-art hot-swap. The game is complete with procedural art; if the
// owner drops a file from ART-REQUESTS.md into assets/gen/ (overwriting its
// 1x1 placeholder), it silently replaces the procedural version at next load.
// Placeholders exist so absent art never 404s; "real art" = bigger than a
// few pixels.
import * as THREE from 'three';

// assets/ is Vite's publicDir, so assets/gen/foo.png is served at <base>gen/foo.png
const url = (file) => `${import.meta.env.BASE_URL}gen/${file}`;

const isReal = (img) => (img?.width ?? img?.naturalWidth ?? 0) > 8;

/**
 * Try to upgrade a procedural texture-backed material. If assets/gen/<file>
 * holds real art it becomes the map (and emissiveMap when the material has one).
 */
export function trySwapTexture(file, mat, { emissive = false } = {}) {
  new THREE.TextureLoader().load(
    url(file),
    (tex) => {
      if (!isReal(tex.image)) {
        tex.dispose();
        return; // placeholder: keep procedural art
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      mat.map = tex;
      if (emissive && 'emissiveMap' in mat) mat.emissiveMap = tex;
      mat.needsUpdate = true;
    },
    undefined,
    () => {} // missing entirely: keep procedural art
  );
}

/** Resolve to a usable <img> URL if real generated art exists, else null. */
export function tryImageURL(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(isReal(img) ? url(file) : null);
    img.onerror = () => resolve(null);
    img.src = url(file);
  });
}

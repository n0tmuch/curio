// Renderer + room: near-black void, one warm key light in a visible shaft of
// dust, vignette + optional depth-of-field, environment for metals.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    strength: { value: 1.25 },
    softness: { value: 0.62 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform float softness;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5)) * strength;
      c.rgb *= smoothstep(0.95, softness, d);
      gl_FragColor = c;
    }`,
};

export const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050403);
    this.scene.fog = new THREE.Fog(0x050403, 6, 14);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 60);

    // The world group is swapped between shelf and box scenes.
    this.world = new THREE.Group();
    this.scene.add(this.world);

    this._buildRoom();
    this._buildDust();

    // post chain
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 4.0, aperture: 0.00045, maxblur: 0.0075 });
    this.bokeh.enabled = !isMobile;
    this.composer.addPass(this.bokeh);
    this.vignette = new ShaderPass(VignetteShader);
    this.composer.addPass(this.vignette);
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  _buildRoom() {
    // warm key in a near-black room
    this.key = new THREE.SpotLight(0xffd9a3, 130, 22, 0.55, 0.55, 1.6);
    this.key.position.set(1.6, 5.2, 2.6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key);
    this.key.target.position.set(0, 0.4, 0);
    this.scene.add(this.key.target);

    this.fill = new THREE.PointLight(0x3a4a66, 2.2, 14); // faint cold fill
    this.fill.position.set(-3.4, 1.4, -2.6);
    this.scene.add(this.fill);
    this.scene.add(new THREE.AmbientLight(0x201810, 0.55));

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x120d09, roughness: 0.85, metalness: 0.05 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.011;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  _buildDust() {
    // motes drifting inside the key light's cone
    this.dustCount = isMobile ? 140 : 260;
    const geo = new THREE.BufferGeometry();
    const max = 400;
    const pos = new Float32Array(max * 3);
    this._dustSeeds = new Float32Array(max * 4);
    for (let i = 0; i < max; i++) {
      this._dustSeeds[i * 4] = Math.random(); // radial
      this._dustSeeds[i * 4 + 1] = Math.random() * Math.PI * 2; // angle
      this._dustSeeds[i * 4 + 2] = Math.random(); // height phase
      this._dustSeeds[i * 4 + 3] = 0.4 + Math.random() * 0.9; // speed
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe5b0,
      size: 0.014,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
    this._dustTime = 0;
  }

  setDust(count) {
    this.dustCount = Math.min(400, count);
  }

  _updateDust(dt) {
    this._dustTime += dt;
    const t = this._dustTime;
    const posAttr = this.dust.geometry.getAttribute('position');
    const lp = this.key.position;
    const tp = this.key.target.position;
    for (let i = 0; i < this.dustCount; i++) {
      const r0 = this._dustSeeds[i * 4];
      const ang = this._dustSeeds[i * 4 + 1] + t * 0.05;
      const hp = (this._dustSeeds[i * 4 + 2] + t * 0.012 * this._dustSeeds[i * 4 + 3]) % 1;
      // point along light axis, radius grows toward target (cone)
      const ax = lp.x + (tp.x - lp.x) * hp;
      const ay = lp.y + (tp.y - lp.y) * hp;
      const az = lp.z + (tp.z - lp.z) * hp;
      const rad = (0.12 + hp * 1.1) * r0;
      const wob = Math.sin(t * 0.7 + i) * 0.03;
      posAttr.setXYZ(i, ax + Math.cos(ang) * rad + wob, ay, az + Math.sin(ang) * rad);
    }
    // park unused motes far away
    for (let i = this.dustCount; i < posAttr.count; i++) posAttr.setXYZ(i, 0, -50, 0);
    posAttr.needsUpdate = true;
  }

  setWorld(group) {
    this.scene.remove(this.world);
    disposeTree(this.world);
    this.world = group;
    this.scene.add(group);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  render(dt, focusDistance) {
    this._updateDust(dt);
    if (this.bokeh.enabled && focusDistance) {
      this.bokeh.uniforms.focus.value += (focusDistance - this.bokeh.uniforms.focus.value) * Math.min(1, dt * 5);
    }
    this.composer.render();
  }
}

export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose?.();
    }
  });
}

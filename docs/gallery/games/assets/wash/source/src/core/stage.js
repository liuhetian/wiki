import * as THREE from 'three';
import { Post } from './post.js';
import { C } from '../config.js';
import { v3 } from '../mat/glsl.js';

export const SUN_DIR = new THREE.Vector3(-0.42, 0.86, 0.4).normalize();

/** Sky colour for a direction; shared by the dome, the environment map and the sea. */
export const GLSL_SKY = /* glsl */ `
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(${v3(C.skyLow)}, ${v3(C.skyTop)}, pow(h, 0.28));
  return mix(c, ${v3(0xe4f2fa)}, exp(-h * 22.0) * 0.6);
}
`;

/** Renderer, noon light, environment and post chain. No game logic here. */
export class Stage {
  constructor() {
    const q = new URLSearchParams(location.search);
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = ['low', 'mid', 'high'].includes(q.get('q')) ? q.get('q') : this.coarse ? 'mid' : 'high';
    this.shot = q.has('shot');
    if (this.shot) document.body.classList.add('shot');

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: this.shot }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 2 : this.quality === 'mid' ? 1.5 : 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    document.body.appendChild(r.domElement);
    this.canvas = r.domElement;
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 900);
    this.scene.add(this.camera);

    // high white sun: short, hard-edged shadows
    const sun = (this.sun = new THREE.DirectionalLight(0xffeccd, 3.5));
    sun.position.copy(SUN_DIR).multiplyScalar(70);
    sun.castShadow = true;
    const ms = this.quality === 'high' ? 4096 : this.quality === 'mid' ? 2048 : 1024;
    sun.shadow.mapSize.set(ms, ms);
    sun.shadow.radius = this.quality === 'high' ? 1.6 : 1.0;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
    Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 17, bottom: -15, near: 30, far: 115 });
    this.scene.add(sun, sun.target);
    // blue sky fill, warm bounce from the floor
    this.scene.add(new THREE.HemisphereLight(0xc6d9f7, 0xd2d4d8, 1.7));
    this.scene.environment = this._environment();
    this.scene.environmentIntensity = 0.5;

    this.post = new Post(r, this.scene, this.camera, this.quality);

    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Sky above, pale walls around, floor glow below: what wet glaze and the pool reflect. */
  _environment() {
    const s = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; ${GLSL_SKY}
        void main() {
          vec3 d = normalize(vD);
          vec3 c = d.y > 0.0 ? skyColor(d) * 1.25 : mix(${v3(0xcfc6b2)}, ${v3(0xe9e2d2)}, -d.y) * 0.8;
          // white walls: low band on three sides, open at the front
          float wall = smoothstep(0.2, 0.17, d.y) * smoothstep(-0.02, 0.0, d.y) * smoothstep(0.8, 0.7, d.z);
          c = mix(c, ${v3(0xfdfaf2)} * 1.35, wall);
          float sun = pow(max(dot(d, normalize(vec3(${SUN_DIR.toArray().map((v) => v.toFixed(4)).join(',')}))), 0.0), 900.0);
          gl_FragColor = vec4(c + vec3(1.0, 0.95, 0.85) * sun * 30.0, 1.0);
        }`,
    }));
    s.add(sky);
    const pm = new THREE.PMREMGenerator(this.renderer), t = pm.fromScene(s, 0.0, 0.1, 100).texture;
    pm.dispose(); sky.geometry.dispose(); sky.material.dispose();
    return t;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const d = this.renderer.getDrawingBufferSize(_v2); this.post.setSize(d.x, d.y);
  }

  /** every: redraw the shadow map once in this many frames. 2 is enough for rocking chairs, 4 for leaves in the breeze. */
  render(every = 1) {
    const sm = this.renderer.shadowMap;
    this.tick = (this.tick ?? 0) + 1;
    sm.autoUpdate = false;
    if (this.tick % every === 0 || this.tick < 3) sm.needsUpdate = true;
    this.renderer.info.reset(); this.post.render();
  }
}
const _v2 = new THREE.Vector2();

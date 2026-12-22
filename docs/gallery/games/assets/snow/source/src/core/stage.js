import * as THREE from 'three';
import { shared } from './materials.js';
import { Post } from './post.js';
import { C } from './palette.js';

/** Renderer, night light rig, fog, post. Owns nothing about the game. */
export function createStage() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const asked = params.get('q');
  const quality = ['low', 'mid', 'high'].includes(asked) ? asked : coarse ? 'mid' : 'high';
  const shot = params.has('shot');
  if (shot) document.body.classList.add('shot');

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
  renderer.setPixelRatio(Math.min(devicePixelRatio, { high: 2, mid: 1.5, low: 1 }[quality]));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // done in the final pass
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.skyLow);
  scene.fog = new THREE.Fog(C.skyLow, 45, 210);
  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.5, 1600);

  // Blue everywhere; only the light sources are warm. Snow facing away from the moon lands on
  // #5a6fa8, facing it on #b9c8ee.
  const hemi = new THREE.HemisphereLight(0x97b0ff, 0x7489d4, 1.12);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xe2eaff, 1.42);
  moon.castShadow = true;
  const ms = quality === 'high' ? 2048 : 1024;
  moon.shadow.mapSize.set(ms, ms);
  moon.shadow.radius = 2.5;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.06;
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 420;
  scene.add(moon, moon.target);

  const post = new Post(renderer, scene, camera, quality);

  let extent = 0, slow = 0, drops = 0;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Vector3();
  const stage = {
    renderer, canvas, scene, camera, hemi, moon, post, quality, coarse, shot, params,
    /** Aim the moon's shadow box at a point, snapped to texels so shadow edges do not crawl. */
    aimMoon(target, e) {
      const dir = shared.uMoonDir.value;
      e = Math.round(e / 6) * 6;
      if (e !== extent) {
        extent = e;
        const c = moon.shadow.camera;
        c.left = -e; c.right = e; c.top = e; c.bottom = -e;
        c.updateProjectionMatrix();
      }
      const texel = (2 * e) / ms;
      right.set(0, 1, 0).cross(dir).normalize();
      up.crossVectors(dir, right);
      const a = Math.round(target.dot(right) / texel) * texel;
      const b = Math.round(target.dot(up) / texel) * texel;
      q.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(dir, target.dot(dir));
      moon.target.position.copy(q);
      moon.position.copy(q).addScaledVector(dir, 200);
    },
    resize() {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      post.setSize(innerWidth, innerHeight);
    },
    render() { renderer.info.reset(); post.render(); },
    /** If the device cannot keep up for a while, trade resolution for frame rate (never below 1×). */
    adapt(dt) {
      if (dt <= 0 || dt > 0.5) return; // tab switch
      slow += ((dt > 1 / 45 ? 1 : 0) - slow) * 0.02;
      const r = renderer.getPixelRatio();
      if (slow > 0.6 && r > 1 && ++drops <= 3) {
        slow = 0;
        renderer.setPixelRatio(Math.max(1, r - 0.35));
        this.resize();
      }
    },
  };
  addEventListener('resize', () => stage.resize());
  stage.resize();
  return stage;
}

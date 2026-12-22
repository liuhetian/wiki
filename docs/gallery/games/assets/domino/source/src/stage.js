import * as THREE from 'three';
import { C } from './palette.js';
import { shared, createWoodMaterial, createFloorMaterial, createWallMaterial } from './materials.js';
import { Post } from './post.js';

/** A small warm room, only used to bake soft reflections for the lacquer. */
function roomEnvironment(renderer) {
  const s = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (color, k, pos, scale, side) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: side ?? THREE.FrontSide }));
    m.position.set(...pos); m.scale.set(...scale); s.add(m);
  };
  add(0xd9c7a8, 0.62, [0, 5, 0], [30, 14, 30], THREE.BackSide);
  add(0xd2b483, 0.55, [0, -2, 0], [29, 0.2, 29]);
  add(0xfff3dc, 1.15, [0, 11.8, 0], [26, 0.2, 26]); // ceiling
  for (const z of [-5.4, 0, 5.4]) add(0xfff2d8, 9, [-14.6, 5.5, z], [0.2, 8, 4.6]); // the unseen window
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture;
  pm.dispose();
  s.traverse((o) => o.material?.dispose());
  box.dispose();
  return tex;
}

/** Renderer, sunny room light with a camera-fitted shadow, endless floor and far wall. */
export function createStage() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = params.get('q') ?? (coarse ? 'mid' : 'high');
  const shot = params.has('shot');
  if (shot) document.body.classList.add('shot');

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: shot });
  // sharp, but never more than about five million pixels a frame; `ease` drops further on slow machines
  let scale = 1;
  const ratio = () => Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.5, Math.sqrt(5e6 / (innerWidth * innerHeight))) * scale;
  renderer.setPixelRatio(ratio());
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.haze);
  scene.fog = new THREE.Fog(C.haze, 70, 190);
  scene.environment = roomEnvironment(renderer);
  scene.environmentIntensity = 0.42;
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 260);

  const hemi = new THREE.HemisphereLight(0xf9eee0, 0xdfc6a2, 0.74);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0da, 3.35);
  sun.castShadow = true;
  const mapSize = quality === 'low' ? 1024 : quality === 'mid' ? 2048 : 3072;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.radius = quality === 'low' ? 2 : 3.2;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  scene.add(sun, sun.target);

  const wood = createWoodMaterial(quality === 'high');
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), createFloorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(520, 60), createWallMaterial());
  wall.position.set(0, 30, -26);
  wall.receiveShadow = true;
  scene.add(floor, wall);

  const post = new Post(renderer, scene, camera, quality);

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio());
    renderer.setSize(innerWidth, innerHeight);
    post.setSize();
  }
  addEventListener('resize', resize);
  resize();

  // Watch real frame times: a run of slow ones lowers the resolution a step. Software rendering (well over
  // a tenth of a second) is left alone, it only ever takes screenshots.
  let slow = 0;
  function ease(ms) {
    if (params.has('q') || shot) return;
    slow = ms > 21 && ms < 110 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 50 && scale > 0.55) { scale *= 0.84; slow = 0; resize(); }
  }

  // Shadow frustum follows the view in whole texels so shadow edges never crawl.
  const right = new THREE.Vector3(), up = new THREE.Vector3(), p = new THREE.Vector3();
  let extent = 0;
  function fitSun(target, half) {
    const e = Math.ceil(half / 4) * 4;
    if (e !== extent) {
      extent = e;
      const c = sun.shadow.camera;
      c.left = -e; c.right = e; c.top = e; c.bottom = -e;
      c.updateProjectionMatrix();
    }
    const dir = shared.uSunDir.value;
    right.set(0, 1, 0).cross(dir).normalize();
    up.copy(dir).cross(right);
    const texel = (2 * e) / mapSize;
    const a = Math.round(target.dot(right) / texel) * texel;
    const b = Math.round(target.dot(up) / texel) * texel;
    p.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(dir, target.dot(dir));
    sun.position.copy(p).addScaledVector(dir, 110);
    sun.target.position.copy(p);
    floor.position.set(Math.round(target.x / 40) * 40, 0, 0);
    wall.position.x = floor.position.x;
  }

  return { renderer, canvas, scene, camera, sun, hemi, post, wood, floor, wall, quality, coarse, shot, params, fitSun, ease };
}

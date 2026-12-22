import * as THREE from 'three';

/** Direction daylight falls from: upper left of the picture. */
export const SUN_DIR = new THREE.Vector3(-0.66, 0.74, -0.14).normalize();
/** Where the window shows up in reflections; a little further back so highlights sit upper left on every dome. */
export const WINDOW_DIR = new THREE.Vector3(-0.60, 0.78, -0.44).normalize();

const glow = (r, g = r, b = r) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });

/** A small photo room drawn with plain emissive boxes: tall window, ceiling bounce, fill card. */
function buildRoom() {
  const s = new THREE.Scene();
  const add = (w, h, d, x, y, z, m, look) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    if (look) o.lookAt(0, 0, 0);
    s.add(o);
    return o;
  };
  // shell
  const R = 60;
  add(0.5, R, R * 2, R, R / 2 - 4, 0, glow(0.34, 0.31, 0.28));         // right wall
  add(0.5, R, R * 2, -R, R / 2 - 4, 0, glow(0.30, 0.30, 0.31));        // left wall
  add(R * 2, R, 0.5, 0, R / 2 - 4, -R, glow(0.26, 0.26, 0.27));        // far wall
  add(R * 2, R, 0.5, 0, R / 2 - 4, R, glow(0.17, 0.155, 0.14));        // behind the viewer
  add(R * 2, 0.5, R * 2, 0, R - 4, 0, glow(0.62, 0.60, 0.57));         // ceiling
  add(R * 2, 0.5, R * 2, 0, -4, 0, glow(0.17, 0.20, 0.175));          // table bounce

  // window: 2 x 3 panes facing the table
  const win = new THREE.Group();
  const pane = glow(17, 18.5, 20.5);
  const pw = 9.2, ph = 10.2, gap = 1.5;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), pane);
    p.position.set((i - 0.5) * (pw + gap), (j - 1) * (ph + gap), 0);
    win.add(p);
  }
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(pw * 2 + gap * 4, ph * 3 + gap * 5), glow(0.9, 0.88, 0.84));
  frame.position.z = -0.4;
  win.add(frame);
  win.position.copy(WINDOW_DIR).multiplyScalar(52);
  win.lookAt(0, 0, 0);
  s.add(win);

  // second, narrower window further along the same wall
  const w2 = new THREE.Mesh(new THREE.PlaneGeometry(7, 22), glow(7.5, 8.2, 9));
  w2.position.set(-50, 24, 26); w2.lookAt(0, 0, 0); s.add(w2);
  // white reflector card on the right and a dim warm ceiling lamp
  const card = new THREE.Mesh(new THREE.PlaneGeometry(26, 18), glow(1.9, 1.8, 1.65));
  card.position.set(44, 22, 12); card.lookAt(0, 0, 0); s.add(card);
  // big soft card behind the viewer's right shoulder, graded top to bottom: gives metal and glaze a front sheen
  for (let i = 0; i < 6; i++) { const k = i / 5, strip = new THREE.Mesh(new THREE.PlaneGeometry(34, 4.3), glow(0.35 + 1.5 * k, 0.35 + 1.48 * k, 0.36 + 1.42 * k)); strip.position.set(22, 6 + i * 4.2, 50); strip.lookAt(0, 6 + i * 4.2, 0); s.add(strip); }
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(4, 32), glow(6.5, 5.4, 4.1));
  lamp.position.set(16, 54, 14); lamp.lookAt(0, 0, 0); s.add(lamp);
  return s;
}

/** Returns { pmrem, cube }: the filtered map for PBR materials and a sharp mip-mapped cube for the plastic. */
export function createEnvironment(renderer, size = 512) {
  const room = buildRoom();
  const gen = new THREE.PMREMGenerator(renderer);
  const pmrem = gen.fromScene(room, 0, 0.1, 400).texture;
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 400, rt);
  cam.update(renderer, room);
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  gen.dispose();
  return { pmrem, cube: rt.texture };
}

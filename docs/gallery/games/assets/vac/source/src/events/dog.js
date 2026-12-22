import * as THREE from 'three';
import { P, rgb } from '../palette.js';
import { findSpot } from '../rooms/layouts.js';
import { seg } from '../quality.js';

const R = 1.75;

/** A big dog asleep on the floor. Its ear twitches when the robot hums by; the cat makes itself small. */
export const dog = {
  id: 'dog', name: '睡着的狗', space: true,
  layout(L) {
    const a = findSpot(L, R, { keep: 2.8, far: 3.2, tries: 260 });
    if (!a) return false;
    L.dog = a;
    L.k.in(a[0], 0, a[1], 0, () => { L.dogOb = L.k.solidRound(R, 0, 0); });
    return true;
  },
  create(room) {
    const [x, z] = room.L.dog, ry = room.r.float(-0.45, 0.45);
    const c = { line: rgb(P.amber), gain: 0.95 };
    const ball = (r) => new THREE.SphereGeometry(r, seg(r < 0.25 ? 16 : 24), seg(r < 0.25 ? 12 : 18));
    // curled up: a big crescent of a body, chin resting on the tail
    const tube = (pts, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg(n), r, seg(16));
    const trunk = room.mover((k) => {
      // rump, back and shoulders form a horseshoe that opens toward the camera
      k.blob(tube([[-1.0, 0.5, 0.35], [-0.98, 0.6, -0.35], [-0.3, 0.68, -0.82], [0.5, 0.66, -0.72], [0.98, 0.56, -0.1]], 0.56), c);
      k.blob(ball(0.6), { ...c, pos: [1.0, 0.54, 0.02], scale: [0.98, 0.95, 1.12] });
      k.blob(ball(0.56), { ...c, pos: [-1.0, 0.5, 0.35], scale: [0.95, 0.9, 1.05] });
      // thigh, hind paw, tail sweeping round to the front, one fore paw sticking out
      k.blob(ball(0.42), { ...c, pos: [1.12, 0.42, 0.42], scale: [0.8, 0.85, 1.1] });
      k.blob(ball(0.2), { ...c, pos: [0.72, 0.16, 0.95], scale: [1.9, 0.75, 1] });
      k.blob(tube([[1.45, 0.34, 0.1], [1.62, 0.2, 0.75], [1.2, 0.15, 1.35], [0.5, 0.15, 1.5]], 0.13, 18), c);
      k.blob(ball(0.13), { ...c, pos: [0.5, 0.15, 1.5] });
      k.blob(ball(0.2), { ...c, pos: [-0.95, 0.15, 1.25], scale: [1, 0.75, 1.9] });
      k.blob(ball(0.19), { ...c, pos: [-0.32, 0.14, 1.42], scale: [1, 0.75, 1.8] });
      // ribs
      for (const [a, b] of [[-0.35, -0.75], [-0.02, -0.8], [0.3, -0.76]]) k.curve([[a, 0.72, b - 0.5], [a + 0.04, 1.22, b - 0.1], [a + 0.1, 1.14, b + 0.36]], 0.22, { color: c.line, width: 0.05 });
    });
    const head = room.mover((k) => {
      k.blob(ball(0.52), { ...c, scale: [1.06, 0.84, 0.98] });
      k.blob(ball(0.3), { ...c, pos: [0.06, -0.13, 0.5], scale: [1.0, 0.74, 1.15] });
      k.blob(ball(0.105), { line: rgb(P.white), pos: [0.07, 0.02, 0.82], scale: [1.25, 0.85, 0.8] });
      // closed eyes and the corner of a smile
      for (const e of [-1, 1]) k.curve([[e * 0.14 + 0.02, 0.2, 0.46], [e * 0.25 + 0.02, 0.14, 0.46], [e * 0.37 + 0.02, 0.2, 0.38]], 1, { color: rgb(P.white), width: 0.06 });
      k.curve([[-0.2, -0.14, 0.66], [0.07, -0.2, 0.8], [0.32, -0.12, 0.66]], 0.5, { color: c.line, width: 0.045 });
      k.path(Array.from({ length: 15 }, (_, i) => { const a = Math.PI * 1.02 + (i / 14) * Math.PI * 0.96; return [Math.cos(a) * 0.5, -0.12 + Math.sin(a) * 0.08, -0.3 + Math.sin(a) * 0.2]; }), 0.9, { color: rgb(P.red), width: 0.09 });
    });
    const ear = (k) => k.blob(new THREE.SphereGeometry(0.28, seg(16), seg(12)).translate(0, -0.2, 0), { ...c, scale: [0.95, 1.45, 0.42] });
    const ears = [room.mover(ear), room.mover(ear)];
    const root = new THREE.Group();
    root.position.set(x, 0, z); root.rotation.y = ry;
    room.group.add(root);
    root.add(trunk, head); head.add(...ears);
    ears[0].position.set(-0.46, 0.28, 0.04); ears[1].position.set(0.46, 0.28, 0.04);
    // a string of z's made of light
    const zs = [0, 1, 2].map(() => { const g = room.mover((k) => k.path([[-0.2, 0.22, 0], [0.2, 0.22, 0], [-0.2, -0.22, 0], [0.2, -0.22, 0]], 0.9, { color: rgb(P.white), width: 0.06 })); return g; });
    let t = 0, phase = 0, twitch = 0, tw = 0, huff = 0, seen = false;
    const wx = room.ox + x, wz = room.oz + z;
    room.L.dogOb.onHit = () => { huff = 1.4; twitch = 1; room.game.sfx.snore(true); };
    return {
      update(dt, game) {
        t += dt;
        const p = phase; phase = (phase + dt / 3.6) % 1;
        const d = Math.hypot(game.robot.x - wx, game.robot.z - wz), near = d < 6.2;
        if (near || d < 14) { if (p < 0.02 && phase >= 0.02) game.sfx.snore(false); if (p < 0.5 && phase >= 0.5) game.sfx.snore(true); }
        const b = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
        trunk.scale.set(1 + b * 0.025, 1 + b * 0.11, 1 + b * 0.03);
        huff = Math.max(0, huff - dt);
        head.position.set(-0.34, 0.6 + b * 0.05 + Math.min(1, huff) * 0.22, 0.9);
        head.rotation.set(0.12 - Math.min(1, huff) * 0.3, 0.22 + Math.min(1, huff) * 0.3, 0.1 - b * 0.05);
        // ears follow the motor sound
        if (near && Math.random() < dt * 2.4) twitch = 1;
        twitch = Math.max(0, twitch - dt * 3.2);
        tw += (twitch * Math.sin(t * 42) * 0.55 + (near ? -0.5 : 0) - tw) * Math.min(1, dt * 22);
        ears[0].rotation.set(0.1, 0.5, -0.5 + tw * 1.5); ears[1].rotation.set(0.1, -0.5, 0.5 - tw * 1.2);
        zs.forEach((g, i) => {
          const u = (t / 3.6 + i / 3) % 1;
          g.position.set(x - 0.2 + Math.sin(u * 5 + i) * 0.25 + u * 0.7, 1.4 + u * 2.6, z + 0.6 - u * 0.5);
          g.scale.setScalar(Math.sin(Math.min(1, u * 1.15) * Math.PI) * (0.55 + u * 0.8) + 0.001);
          g.rotation.set(-0.7, 0, Math.sin(u * 6) * 0.25);
        });
        if (near) { game.catLow = Math.max(game.catLow ?? 0, 1); game.look = { x: wx, y: 0.6, z: wz, dog: true }; if (!seen) { seen = true; game.seenEvents.add('dog'); } } else if (game.look?.dog) game.look = null;
        game.story = near ? '嘘……它在睡觉' : '';
      },
      trigger(game) { const q = game.robot, s = wx > room.ox ? -1 : 1; q.x = wx + s * 4.4; q.z = Math.min(room.z0 - 1.5, wz + 2.2); q.heading = -s * 1.1 + Math.PI * 0; q.vx = q.vz = 0; },
      state: () => ({ breathing: +phase.toFixed(2), near: seen, earTwitch: +tw.toFixed(2) }),
    };
  },
};

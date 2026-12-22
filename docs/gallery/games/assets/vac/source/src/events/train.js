import { P, rgb, AMBER, CYAN, GREEN } from '../palette.js';
import { circle, distance } from '../world/collide.js';
import { CARRY, BEAN_R } from '../world/beans.js';

const CARS = [0, 1.75, 3.35]; // distance behind the engine's centre
const LOAD = 110;
const GAUGE = 0.42;

/** Closed track: a rounded rectangle, stored as points with running length. */
export function makeTrack({ x, z, a, b }) {
  const r = Math.min(a, b) * 0.62, pts = [];
  for (const [sx, sz, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 12; i++) {
    const t = (q + i / 12) * Math.PI / 2;
    pts.push([x + sx * (a - r) + Math.cos(t) * r, z + sz * (b - r) + Math.sin(t) * r]);
  }
  const len = [0];
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; len.push(len[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const L = len[pts.length];
  return {
    L, pts,
    at(s) {
      s = ((s % L) + L) % L;
      let i = 0, j = pts.length;
      while (j - i > 1) { const m = (i + j) >> 1; if (len[m] <= s) i = m; else j = m; }
      const p = pts[i], q = pts[(i + 1) % pts.length], d = len[i + 1] - len[i] || 1, u = (s - len[i]) / d;
      return { x: p[0] + (q[0] - p[0]) * u, z: p[1] + (q[1] - p[1]) * u, a: Math.atan2(q[0] - p[0], q[1] - p[1]) };
    },
  };
}

/** Track, engine and two wagons going round. With `loaded`, the last wagon is heaped with beans. */
export function trainSet(room, spec, loaded) {
  const k = room.kit, T = makeTrack(spec);
  for (const e of [GAUGE, -GAUGE]) {
    const rail = [];
    for (let s = 0; s < T.L; s += 0.55) { const p = T.at(s); rail.push([p.x + Math.cos(p.a) * e, 0.05, p.z - Math.sin(p.a) * e]); }
    k.path(rail, 0.55, { closed: true, width: 0.05 });
  }
  for (let s = 0; s < T.L; s += 0.8) { const p = T.at(s), c = Math.cos(p.a) * 0.66, q = Math.sin(p.a) * 0.66; k.seg([p.x + c, 0.03, p.z - q], [p.x - c, 0.03, p.z + q], 0.24, { width: 0.07 }); }

  const engine = room.mover((q) => {
    const c = { line: rgb(P.cyan) };
    q.box(0.95, 0.35, 1.5, 0, 0.16, 0, { ...c, r: 0.06 });
    q.rod([0, 0.82, -0.1], [0, 0.82, 0.78], 0.34, 0.34, c);
    q.box(0.95, 0.95, 0.62, 0, 0.5, -0.45, { ...c, r: 0.05 });
    q.box(1.1, 0.1, 0.78, 0, 1.45, -0.45, { line: rgb(P.magenta), r: 0.05 });
    q.cyl(0.1, 0.17, 0.42, 0, 1.1, 0.5, { line: rgb(P.amber), n: 12 });
    q.dot(0, 0.86, 0.84, P.lamp, 2.6, 0.2);
    wheels(q, c.line, [-0.45, 0.1, 0.55]);
  });
  const wagon = (line, filled) => (q) => {
    q.box(0.98, filled ? 0.3 : 0.62, 1.15, 0, 0.2, 0, { line: rgb(line), r: 0.05 });
    if (filled) { q.path([[-0.55, 0.95, 0.64], [0.55, 0.95, 0.64], [0.55, 0.95, -0.64], [-0.55, 0.95, -0.64]], 1, { closed: true, color: rgb(line) }); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) q.seg([x * 0.47, 0.5, z * 0.56], [x * 0.55, 0.95, z * 0.64], 0.9, { color: rgb(line) }); }
    wheels(q, rgb(line), [-0.36, 0.36]);
    q.seg([0, 0.28, 0.58], [0, 0.28, 0.95], 0.5, { width: 0.05 });
  };
  const cars = [engine, room.mover(wagon(P.amber, false)), room.mover(wagon(P.green, true))];
  const obs = cars.map(() => circle(0, 0, 0.66, { soft: true, light: true }));
  room.obstacles.push(...obs);

  // the load rides along as carried beans
  const cargo = [];
  if (loaded) {
    for (let i = 0; i < LOAD; i++) {
      const l = Math.floor(i / 30), q = i % 30;
      const id = room.beans.add(room.ox, 0.5, room.oz, [AMBER, GREEN, CYAN][i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0], { state: CARRY, size: BEAN_R, seed: room.r.next() });
      if (id >= 0) cargo.push({ id, x: ((q % 5) - 2) * 0.205 * (1 - l * 0.12), z: (Math.floor(q / 5) - 2.5) * 0.2 * (1 - l * 0.12), y: 0.6 + l * 0.19 + room.r.float(0, 0.06) });
    }
  }
  let s = room.r.float(0, T.L), v = 2.6, wob = 0, wobV = 0, puff = 0, cool = 0, acc = 0, spilling = 0, dir = 1, wait = 0, back = 0;
  const set = {
    cargo, spilled: false,
    update(dt, game) {
      const on = game.current === room, r = game.robot;
      // stops for a robot on the rails; if it stays there, toots and backs away for a while, so it
      // can never pin the robot against a table leg
      const lead = dir > 0 ? s + 1.6 : s - CARS[2] - 1.5;
      const e = T.at(lead), blocked = Math.hypot(room.ox + e.x - r.x, room.oz + e.z - r.z) < 1.75;
      wait = blocked ? wait + dt : 0;
      if (wait > 0.7) { wait = 0; dir = -dir; back = 3.2; if (on) game.sfx.toot(); }
      if (dir < 0 && (back -= dt) <= 0) dir = 1;
      const want = blocked ? 0 : 2.6 * dir;
      v += (want - v) * Math.min(1, dt * (blocked ? 9 : 1.6));
      s += v * dt;
      wobV += (-wob * 130 - wobV * 5) * dt; wob += wobV * dt;
      cars.forEach((g, i) => {
        const p = T.at(s - CARS[i]);
        g.position.set(p.x, Math.abs(wob) * 0.12, p.z);
        g.rotation.set(0, p.a, i === 2 ? wob : wob * 0.35);
        obs[i].x = room.ox + p.x; obs[i].z = room.oz + p.z;
      });
      if (on) { acc += Math.abs(v) * dt; if (acc > 1.5) { acc = 0; const d = Math.hypot(obs[0].x - r.x, obs[0].z - r.z); if (d < 15) game.sfx.clack(1 - d / 17); } }
      puff -= dt;
      if (puff <= 0 && on) { puff = 0.28; const p = T.at(s + 0.5); game.sparks.emit(room.ox + p.x, 1.7, room.oz + p.z, 0, 1.2, 0, [0.5, 0.5, 0.62], { size: 0.16, life: 1.1, g: -0.6, drag: 1, ring: 1, gain: 0.5 }); }
      const g = cars[2], c = Math.cos(g.rotation.y), q = Math.sin(g.rotation.y), B = room.beans;
      for (const b of cargo) {
        const lx = b.x * Math.cos(wob) - b.y * Math.sin(wob) * 0.8;
        B.x[b.id] = obs[2].x + lx * c + b.z * q; B.z[b.id] = obs[2].z - lx * q + b.z * c; B.y[b.id] = b.y + g.position.y;
        B.write(b.id, 0, 0, 0, 0.15);
      }
      // a knock from the robot: any wagon will do
      cool -= dt;
      const hit = obs.findIndex((o) => Math.hypot(o.x - r.x, o.z - r.z) < r.R + o.r + 0.12);
      if (on && hit >= 0 && cool <= 0 && Math.hypot(r.vx, r.vz) + Math.abs(v) > 1.6) { cool = 1.0; wobV += (hit === 2 ? 9 : 6) * (room.r.chance(0.5) ? 1 : -1); game.sfx.toot(); set.knock(game, obs[hit], r); }
      if (spilling > 0 && cargo.length) {
        spilling -= dt;
        const n = Math.min(cargo.length, Math.ceil(dt * 75));
        for (let i = 0; i < n; i++) {
          const b = cargo.pop(), a = room.r.float(0, 6.28), p = room.r.float(1.2, 3.8);
          B.launch(b.id, Math.cos(a) * p + Math.sin(g.rotation.y) * v * 0.6, room.r.float(3.5, 7), Math.sin(a) * p + Math.cos(g.rotation.y) * v * 0.6);
        }
        if (!cargo.length) v = Math.max(v, 3.4);
      }
    },
    knock(game) {
      if (!cargo.length || spilling > 0) return;
      spilling = 4; set.spilled = true;
      game.sfx.spill(26); game.seenEvents.add('train');
    },
    engine: () => obs[0],
  };
  return set;
}

function wheels(q, line, at) { for (const x of [0.5, -0.5]) for (const z of at) q.path(Array.from({ length: 13 }, (_, i) => [x, 0.2 + Math.cos(i * 0.5236) * 0.19, z + Math.sin(i * 0.5236) * 0.19]), 0.75, { color: line, width: 0.05 }); }

export const train = {
  id: 'train', name: '玩具火车', space: true,
  /** The kids' room has its track already; elsewhere look for a loop with nothing on it. */
  layout(L) {
    if (L.track) return true;
    const { r, hx, hz, k } = L, [ox, oz] = k.origin;
    const solids = k.obstacles.filter((o) => !o.soft);
    for (let i = 0; i < 160; i++) {
      const a = r.float(2.9, Math.min(6, hx - 2.2)), b = r.float(2.4, 4), x = r.float(-hx + a + 1, hx - a - 1), z = r.float(-hz + b + 2.6, hz - b - 3);
      const T = makeTrack({ x, z, a, b });
      if (T.pts.every(([px, pz]) => distance(solids, px + ox, pz + oz) > 0.95 && Math.hypot(px - L.en, pz - hz) > 3.2 && Math.hypot(px - L.ex, pz + hz) > 3.2)) { L.track = { x, z, a, b }; return true; }
    }
    return false;
  },
  create(room) {
    const t = room.train;
    return {
      update(dt, game) {
        const e = t.engine(), near = Math.hypot(e.x - game.robot.x, e.z - game.robot.z) < 5;
        if (near) game.look = { x: e.x, y: 0.8, z: e.z, train: true }; else if (game.look?.train) game.look = null;
        game.story = t.spilled ? '' : '小火车拉着一车豆子，撞它一下';
      },
      trigger(game) { t.knock(game); },
      state: () => ({ cargo: t.cargo.length, spilled: t.spilled }),
    };
  },
};

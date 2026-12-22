import * as F from '../rooms/furniture.js';
import { gap } from '../world/collide.js';
import { BEANS } from '../palette.js';
import { FLY } from '../world/beans.js';

const COUNT = 190;

/** The cat hops off, scrabbles a hoard of beans out from under a cupboard, and hops back on. */
export const stash = {
  id: 'stash', name: '猫的私货', space: true, beans: COUNT,
  layout(L) {
    const { hx, hz, r, k } = L, W = 4.6;
    for (let i = 0; i < 80; i++) {
      const side = r.int(0, 2), t = r.float(-1, 1);
      const x = side === 2 ? t * (hx - 3.4) : (side ? 1 : -1) * (hx - 1.0), z = side === 2 ? -hz + 1.0 : t * (hz - 4);
      const ry = side === 2 ? 0 : side ? -Math.PI / 2 : Math.PI / 2;
      if (Math.hypot(x - L.ex, z + hz) < 6 || Math.hypot(x - L.en, z - hz) < 6.6) continue;
      const n = k.obstacles.length;
      k.in(x, 0, z, ry, () => k.solidBox(W, 1.9, 0, 0));
      const o = k.obstacles[n];
      if (k.obstacles.every((q) => q === o || q.wall || q.soft || q.leg || Math.min(gap(o, q), gap(q, o)) > 2.8)) { k.obstacles.length = n; k.in(x, 0, z, ry, () => F.cupboard(k, W)); L.stash = { x, z, ry }; return true; }
      k.obstacles.length = n;
    }
    return false;
  },
  create(room, game) {
    const { x, z, ry } = room.L.stash, fx = Math.sin(ry), fz = Math.cos(ry);
    const front = [room.ox + x + fx * 2.1, room.oz + z + fz * 2.1]; // where the cat digs
    let phase = 'wait', call = 0, t = 0, left = COUNT, acc = 0, pawT = 0;
    const B = room.beans, r = room.r;
    room.beans.carried = COUNT; // counted in the total from the start
    const go = (g) => {
      const { cat, robot } = g;
      if (phase !== 'wait' || cat.state !== 'ride') return;
      phase = 'go'; g.seenEvents.add('stash');
      g.sfx.meow({ pitch: 1.2, dur: 0.4 });
      // hop to the floor beside the robot, run over, dig
      const route = room.nav.route(robot.x, robot.z, front[0], front[1]);
      const pts = [...route.slice(0, -1), front];
      const first = pts[0] ?? front, dx = first[0] - robot.x, dz = first[1] - robot.z, d = Math.hypot(dx, dz) || 1;
      const land = [robot.x + dx / d * Math.min(d, 2.6), robot.z + dz / d * Math.min(d, 2.6)];
      cat.leapTo((v) => v.set(land[0], 0, land[1]), { dur: 0.5, height: 1.2, then: () => cat.runAlong(pts, () => { cat.state = 'dig'; cat.yaw = ry + Math.PI; phase = 'dig'; t = 0; }) });
    };
    return {
      update(dt, g) {
        if (g.current !== room) return;
        const { cat, robot } = g;
        if (phase === 'wait' && room.progress > 0.22 && g.roomTime > 3) go(g);
        if (phase === 'dig') {
          t += dt;
          pawT -= dt;
          if (pawT <= 0) { pawT = 0.14; g.sfx.scratch(); }
          // beans spray out backwards between its legs, past the cat
          acc += dt * 52;
          while (acc >= 1 && left > 0) {
            acc--; left--;
            const a = ry + r.float(-0.85, 0.85), p = r.float(2.6, 7.2);
            const c = r.chance(0.6) ? room.def.bean : r.int(0, BEANS.length - 1);
            const id = B.add(room.ox + x + fx * 1.15 + fz * r.float(-0.7, 0.7), 0.35, room.oz + z + fz * 1.15 - fx * r.float(-0.7, 0.7), c, { state: FLY, seed: r.next() });
            if (id < 0) { room.total--; continue; }
            B.vx[id] = Math.sin(a) * p; B.vz[id] = Math.cos(a) * p; B.vy[id] = r.float(3.2, 7.5);
          }
          if (left <= 0 && t > 1) { phase = 'sit'; t = 0; call = 0.3; cat.state = 'idle'; cat.perk(1.2); }
        }
        if (phase === 'sit') {
          // proud of itself: waits to be picked up, comes running if nobody does
          t += dt; call -= dt;
          const d = Math.hypot(robot.x - cat.object.position.x, robot.z - cat.object.position.z);
          cat.yaw += Math.atan2(Math.sin(Math.atan2(robot.x - cat.object.position.x, robot.z - cat.object.position.z) - cat.yaw), Math.cos(Math.atan2(robot.x - cat.object.position.x, robot.z - cat.object.position.z) - cat.yaw)) * Math.min(1, dt * 4);
          if (call <= 0) { call = 2.6; g.sfx.meow({ pitch: 1.15, dur: 0.42, vol: 0.14 }); }
          if (d < 5.5 || t > 9) {
            phase = 'back';
            const back = () => {
              // close enough to jump? otherwise run after the robot
              const d = Math.hypot(robot.x - cat.object.position.x, robot.z - cat.object.position.z);
              if (d < 4.6) cat.leapTo((v) => cat.saddle(v), { dur: 0.62, height: 1.9, then: () => { cat.rideOn(robot); robot.squashV -= 4; phase = 'done'; } });
              else {
                const q = room.nav.route(cat.object.position.x, cat.object.position.z, robot.x, robot.z);
                const s = q[0] ?? [robot.x, robot.z], o = cat.object.position, L = Math.hypot(s[0] - o.x, s[1] - o.z) || 1, m = Math.min(L, 2.2);
                cat.runAlong([[o.x + (s[0] - o.x) / L * m, o.z + (s[1] - o.z) / L * m]], back, 13.5);
              }
            };
            back();
          }
        }
        const out = phase === 'go' || phase === 'dig' || phase === 'sit';
        if (out) g.look = null;
        g.story = phase === 'sit' ? '猫守着它的私货，去接它' : out ? '猫去扒它的私货了' : '';
      },
      trigger: (g) => go(g),
      state: () => ({ phase, left }),
    };
  },
};

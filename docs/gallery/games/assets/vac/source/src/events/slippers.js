import { P, rgb } from '../palette.js';
import { findSpot } from '../rooms/layouts.js';
import { circle, sdf } from '../world/collide.js';

const R = 0.78;

/** Two slippers on the floor. Bumping one sends it sliding; keep pushing and it ends in a corner. */
export const slippers = {
  id: 'slippers', name: '拖鞋',
  layout(L) {
    const a = findSpot(L, 2.1, { keep: 0.6, far: 2.4 });
    if (!a) return false;
    L.slippers = a;
    L.clear.push([a[0], a[1], 1.95]);
    return true;
  },
  create(room) {
    const { r, L } = room;
    const [cx, cz] = L.slippers, ry = r.float(0, 6.28);
    const items = [1, -1].map((s) => {
      const g = room.mover((k) => {
        const c = rgb(P.magenta), o = { color: c, width: 0.065 };
        // sole: waisted outline, body, and a fluffy strap over the toes
        const sole = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, z = Math.sin(a) * 1.05, w = 0.46 + 0.08 * Math.sin(z * 1.6 + 0.3) - (z < 0 ? 0.05 : 0); return [Math.cos(a) * w, z]; });
        k.in(0, 0, 0, 0, () => {
          k.panel(sole.map(([x, z]) => [x, -z]), 0.2, { rot: [-Math.PI / 2, 0, 0], line: c, back: 0.6 });
          for (const q of [0.34, 0.5, 0.66]) k.curve([[-0.5, 0.2, q - 0.1], [-0.36, 0.55, q + 0.02], [0, 0.68, q + 0.05], [0.36, 0.55, q + 0.02], [0.5, 0.2, q - 0.1]], q === 0.5 ? 0.45 : 1, o);
          k.curve([[-0.5, 0.2, 0.24], [-0.3, 0.64, 0.45], [0, 0.72, 0.55], [0.3, 0.64, 0.45], [0.5, 0.2, 0.24]], 0.9, o);
          for (const e of [-0.14, 0.14]) { k.seg([e * 1.2, 0.71, 0.62], [e * 1.9, 1.12, 0.5], 0.9, { color: rgb(P.white), width: 0.08 }); } // bunny ears
        });
      }, P.magenta);
      const p = { g, x: room.ox + cx + Math.cos(ry) * s * 0.75, z: room.oz + cz - Math.sin(ry) * s * 0.75, vx: 0, vz: 0, a: ry + s * 0.12, w: 0, moved: 0 };
      const ob = circle(p.x, p.z, R, { soft: true, light: false });
      p.ob = ob;
      // the robot keeps rolling: it hands over speed and is only slowed a little
      ob.push = (bot, n, depth) => {
        const vn = -(bot.vx * n.nx + bot.vz * n.nz);
        p.x -= n.nx * depth; p.z -= n.nz * depth;
        const rel = vn + (p.vx * n.nx + p.vz * n.nz);
        if (rel > 0) {
          p.vx -= n.nx * rel * 1.12; p.vz -= n.nz * rel * 1.12;
          p.w += (n.nx * Math.cos(p.a) - n.nz * Math.sin(p.a)) * rel * 0.55;
          if (rel > 1.2) room.game.sfx.scuff(Math.min(1.6, rel / 4));
          bot.vx *= 0.985; bot.vz *= 0.985;
          p.touched = true;
        }
        // stuck against a wall: now it is a thing to bump into
        ob.firm = p.jam > 0.04;
      };
      room.obstacles.push(ob);
      return p;
    });
    const n = { nx: 0, nz: 0 };
    let seen = false;
    return {
      items,
      update(dt, game) {
        const solids = room.obstacles.filter((o) => !o.soft && !o.leg);
        for (const p of items) {
          const e = Math.exp(-dt * 2.1);
          p.vx *= e; p.vz *= e; p.w *= Math.exp(-dt * 2.6);
          p.x += p.vx * dt; p.z += p.vz * dt; p.a += p.w * dt;
          p.moved += Math.hypot(p.vx, p.vz) * dt;
          p.jam = Math.max(0, (p.jam ?? 0) - dt);
          for (const o of solids) {
            const d = sdf(o, p.x, p.z, n) - R;
            if (d < 0) {
              p.x -= n.nx * d; p.z -= n.nz * d;
              const vn = p.vx * n.nx + p.vz * n.nz;
              if (vn < 0) { if (vn < -2) game.sfx.scuff(0.9); p.vx -= 1.3 * vn * n.nx; p.vz -= 1.3 * vn * n.nz; p.w *= -0.5; }
              p.jam = 0.12;
            }
          }
          for (const q of items) if (q !== p) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1; if (d < R * 1.3) { const u = (R * 1.3 - d) / 2 / d; p.x += dx * u; p.z += dz * u; q.x -= dx * u; q.z -= dz * u; } }
          p.ob.x = p.x; p.ob.z = p.z;
          p.g.position.set(p.x - room.ox, 0, p.z - room.oz);
          p.g.rotation.y = p.a;
        }
        const near = items.reduce((m, p) => { const d = Math.hypot(p.x - game.robot.x, p.z - game.robot.z); return d < m.d ? { d, p } : m; }, { d: 9, p: null });
        if (near.p && near.d < 5.5) game.look = { x: near.p.x, y: 0.3, z: near.p.z }; else if (game.look?.slip) game.look = null;
        if (game.look) game.look.slip = true;
        if (!seen && items.some((p) => p.moved > 0.5)) { seen = true; game.seenEvents.add('slippers'); }
        game.story = !seen && near.d < 8 ? '地上有一双拖鞋，撞一下试试' : '';
      },
      trigger(game) { const p = items[0], b = game.robot; b.x = p.x; b.z = p.z + 3.4; b.heading = Math.PI; b.vx = 0; b.vz = -8; },
      state: () => ({ moved: items.map((p) => +p.moved.toFixed(2)), at: items.map((p) => [+(p.x - room.ox).toFixed(2), +(p.z - room.oz).toFixed(2)]) }),
    };
  },
};

import { gap } from '../world/collide.js';
import * as Live from '../rooms/live.js';

/** An aquarium. The fish notice the light and crowd against the glass to look at it. */
export const tank = {
  id: 'tank', name: '鱼缸', space: true,
  layout(L) {
    if (L.tank) return true; // the sunroom already has one
    const { hx, hz, r, k } = L;
    // against a side wall or the far wall
    for (let i = 0; i < 60; i++) {
      const side = r.int(0, 2), t = r.float(-1, 1);
      const x = side === 2 ? t * (hx - 4) : (side ? 1 : -1) * (hx - 1.25), z = side === 2 ? -hz + 1.25 : t * (hz - 4.5);
      const ry = side === 2 ? 0 : side ? -Math.PI / 2 : Math.PI / 2;
      if (Math.hypot(x - L.ex, z + hz) < 6.6 || Math.hypot(x - L.en, z - hz) < 7) continue;
      const n = k.obstacles.length;
      k.in(x, 0, z, ry, () => k.solidBox(5.2, 2.4, 0, 0));
      const o = k.obstacles[n];
      const clear = k.obstacles.every((q) => q === o || q.wall || q.soft || q.leg || far(o, q));
      if (!clear) { k.obstacles.length = n; continue; }
      L.tank = { x, z, ry };
      L.live.push((room) => Live.tank(room, L.tank));
      return true;
    }
    return false;
  },
  create(room) {
    const t = room.L.tank, x = room.ox + t.x + Math.sin(t.ry) * 4.2, z = room.oz + t.z + Math.cos(t.ry) * 4.2;
    const fish = () => room.live.find((o) => o.fish);
    return {
      update(dt, game) {
        const near = Math.hypot(game.robot.x - x, game.robot.z - z) < 5;
        if (near) game.look = { x: room.ox + t.x, y: 2.4, z: room.oz + t.z, tank: true }; else if (game.look?.tank) game.look = null;
        game.story = near ? '金鱼全游过来看你' : '';
      },
      trigger(game) { const b = game.robot; b.x = x; b.z = z; b.heading = t.ry + Math.PI; b.vx = b.vz = 0; },
      state: () => ({ gathered: fish()?.gathered, near: +(fish()?.near ?? 0).toFixed(2) }),
    };
  },
};

const far = (a, b) => Math.min(gap(a, b), gap(b, a)) > 2.8;

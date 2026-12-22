import { shared, updateVisibility } from '../fx/light.js';
import { rayHit } from '../world/collide.js';

const DUR = 3.3;

/** A car turns outside: its light comes in through the window and crosses the whole room once. */
export const headlights = {
  id: 'headlights', name: '窗外的车灯', window: true,
  create(room) {
    const w = room.L.window ?? { x: -room.L.hx, z: 0, s: -1, y: 4 };
    let t = -1, runs = 0;
    const fire = (g) => { t = 0; runs++; g.sfx.passing(); g.seenEvents.add('headlights'); };
    return {
      update(dt, g) {
        if (g.current !== room) return;
        if (t < 0 && ((runs === 0 && (room.progress > 0.3 || g.roomTime > 22)) || (runs === 1 && room.progress > 0.72))) fire(g);
        if (t < 0) return;
        t += dt;
        const u = Math.min(1, t / DUR), e = u * u * (3 - 2 * u);
        const a = -1.02 + e * 2.04; // the beam swings from the camera side to the far side
        const cx = Math.cos(a) * -w.s, cz = -Math.sin(a), dip = -0.3;
        const L = Math.hypot(cx, cz, dip);
        shared.uSweepPos.value.set(room.ox + w.x - cx * 6, w.y + 1.6, room.oz + w.z - cz * 6);
        shared.uSweepDir.value.set(cx / L, dip / L, cz / L);
        shared.uSweep.value = Math.min(1, u * 6) * Math.min(1, (1 - u) * 6);
        const tall = room.obstacles.filter((o) => !o.leg && !o.wall && !o.door);
        updateVisibility(2, shared.uSweepPos.value.x, shared.uSweepPos.value.z, Math.atan2(cx, cz), (x, z, dx, dz, max) => { let m = max; for (const o of tall) m = rayHit(o, x, z, dx, dz, m); return m; }, 90);
        g.story = '外面有辆车开过去';
        if (u >= 1) { t = -1; shared.uSweep.value = 0; g.story = ''; }
      },
      trigger: fire,
      dispose() { shared.uSweep.value = 0; },
      state: () => ({ t: +t.toFixed(2), runs }),
    };
  },
};

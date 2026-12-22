import { P } from '../palette.js';
import { Robot } from '../actors/robot.js';
import { Pilot } from '../actors/pilot.js';

/** Another robot at work in the same room. They mind their own business and wink when they meet. */
export const twin = {
  id: 'twin', name: '另一台机器人',
  create(room, game) {
    const bot = new Robot({
      scene: room.group.parent, mats: game.actorMats, row: 1, tint: P.magenta, brightness: 0.8,
      hooks: { rgb: game.robot.hooks.rgb, onEat: () => { room.eaten++; mine++; }, onPuff: (c, r) => { if (room === game.current) game.puff(c, r); }, onBump: (v, o, r) => game.bumped(v, o, r) },
    });
    let mine = 0, cool = 0, met = 0;
    const k = room.nav.nearest(room.exitX, room.z1 + 3.5);
    bot.reset(room.nav.cx(k), room.nav.cz(k), 0);
    bot.whiteMat.uniforms.uColor.value.set(P.magenta);
    bot.lampK = 0;
    const pilot = new Pilot(bot, { speed: 0.6, seed: 3.7 });
    room.guests = [bot];
    // each is a round obstacle to the other
    const me = { x: 0, z: 0, r: bot.R, soft: true, light: true, owner: bot };
    room.obstacles.push(me);
    return {
      bot,
      update(dt, g) {
        const on = g.current === room;
        bot.lampK += ((on ? 1 : 0) - bot.lampK) * Math.min(1, dt * 1.5);
        if (!on) { bot.place(); return; }
        const r = g.robot, d = Math.hypot(r.x - bot.x, r.z - bot.z);
        if (g.roomTime > 1.2) pilot.update(dt, room, g.robots); else bot.wish = null;
        // step aside when they get close
        if (d < 4.2 && bot.wish) { const k2 = (4.2 - d) * 0.5; bot.wish.x += (bot.x - r.x) / d * k2; bot.wish.z += (bot.z - r.z) / d * k2; const L = Math.hypot(bot.wish.x, bot.wish.z) || 1; bot.wish.x /= L; bot.wish.z /= L; }
        me.x = bot.x; me.z = bot.z;
        // keep them apart; the shove goes to both
        if (d < bot.R * 2) {
          const nx = (bot.x - r.x) / (d || 1), nz = (bot.z - r.z) / (d || 1), p = bot.R * 2 - d;
          bot.x += nx * p * 0.6; bot.z += nz * p * 0.6; bot.vx += nx * 2.2; bot.vz += nz * 2.2;
        }
        cool -= dt;
        if (d < 5.4 && cool <= 0) { cool = 6; met++; r.wink(0.75); bot.wink(0.75); g.sfx.beep(true); g.later = 0.4; g.seenEvents.add('twin'); g.cat.perk?.(0.5); }
        if (g.later > 0) { g.later -= dt; if (g.later <= 0) g.sfx.beep(false); }
        if (d < 6.5) g.look = { x: bot.x, y: 0.5, z: bot.z, twin: true }; else if (g.look?.twin) g.look = null;
        g.story = cool > 3.5 ? '擦肩而过，互相闪了一下灯' : '';
      },
      trigger(g) { g.robot.x = bot.x + 4.6 * Math.sign(room.ox - bot.x || 1); g.robot.z = bot.z; g.robot.vx = g.robot.vz = 0; },
      dispose() { bot.dispose(); },
      state: () => ({ ate: mine, met, at: [+(bot.x - room.ox).toFixed(1), +(bot.z - room.oz).toFixed(1)] }),
    };
  },
};

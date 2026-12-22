import * as THREE from 'three';
import { createDesk } from './props/desk.js';
import { createBox } from './props/box.js';
import { createKnife, createPaperBall, createTape, createLabel, createTapeScrap, createCrumbs } from './props/clutter.js';

/** Everything that stays on the table for the whole session, placed for the current screen shape. */
export function createTable(scene, renderer) {
  const desk = createDesk(renderer); scene.add(desk);
  const box = createBox(); scene.add(box.group);
  const knife = createKnife(), ball = createPaperBall(3.9, 2), ball2 = createPaperBall(2.5, 9, '#d8c3a0'), label = createLabel();
  const t1 = createTape(17, 4.6, 4, { lift: 1.1, twist: 0.35 }), t2 = createTape(10, 4.6, 9, { lift: 2.8, twist: -1.1 });
  scene.add(knife, ball, ball2, label, t1, t2);
  // loose paper left in the bottom of the box
  const fill = [[-11.5, 1.2, -7.5, 0.4], [11.8, 0.6, 7.2, 2.1], [11.0, 1.4, -7.2, 3.6], [-12, 0.4, 7.4, 5.0]].map(([x, y, z, r], i) => { const b = (i % 2 ? ball2 : ball).clone(); b.position.set(x, y - 0.6, z); b.rotation.set(r, r * 2, 0); b.scale.setScalar(i % 2 ? 1.15 : 0.72); box.group.add(b); return b; });
  const crumbs = createCrumbs(21, 46); scene.add(crumbs);
  const scrap = createTapeScrap(4.6, 5.4, 12, (y) => -0.36 - 0.5 * Math.min(1, (y + 2.9) / 6.8) ** 2); scrap.position.set(-3.2, 2.9, 0); box.onFlap.add(scrap);
  const put = (o, x, z, ry) => { o.position.x = x; o.position.z = z; o.rotation.y = ry; };
  for (const o of [box.group, knife, ball, ball2, label]) o.traverse((m) => { if (m.isMesh && m.castShadow) m.layers.enable(3); });
  return {
    box,
    /** Where the parcel comes out of, and how far the box is turned. */
    mouth: new THREE.Vector3(), boxTurn: 0, fill,
    layout(portrait) {
      if (portrait) {
        put(box.group, 0.5, -34.2, 0.06);
        put(knife, 4.5, 23.5, 0.22); put(label, -8.2, 25.5, 0.20); put(ball, 13.6, 17.4, 0.4); put(ball2, -14.4, 16.2, 1.4);
        put(t1, -23.5, -18.4, -0.10); put(t2, 8.0, 31.0, -0.3);
        crumbs.scatter([[3, -20.4, 5, 16], [9, 19.5, 4, 14], [-4, 18.5, 5, 10]]);
      } else {
        put(box.group, -7.5, -28.2, 0.36);
        put(knife, 18.8, 6.8, 1.16); put(label, -19.8, 4.6, 0.26); put(ball, 21.0, -14.6, 0.4); put(ball2, 13.0, -14.4, 1.4);
        put(t1, -35.5, -5.6, 0.10); put(t2, 15.6, 12.4, 0.35);
        crumbs.scatter([[5, -13.6, 5, 18], [16.4, -2.2, 3.5, 14], [-15.6, -8.6, 2.6, 8], [15.5, 10, 2.5, 6]]);
      }
      this.mouth.set(box.group.position.x, 0, box.group.position.z); this.boxTurn = box.group.rotation.y;
    },
  };
}

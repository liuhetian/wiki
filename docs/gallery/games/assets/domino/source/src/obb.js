// Oriented boxes as flat arrays: [cx,cy,cz, ax,ay,az, bx,by,bz, cx,cy,cz, ha,hb,hc].
// Used both to keep tipping dominoes from passing through anything and to test placements.

export function makeObb() { return new Float64Array(15); }

/** Upright box with a yaw (local x/z half sizes hx, hz; from y0 to y1). */
export function boxObb(x, z, hx, hz, yaw, y0, y1, out = makeObb()) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out[0] = x; out[1] = (y0 + y1) / 2; out[2] = z;
  out[3] = c; out[4] = 0; out[5] = -s;
  out[6] = 0; out[7] = 1; out[8] = 0;
  out[9] = s; out[10] = 0; out[11] = c;
  out[12] = hx; out[13] = (y1 - y0) / 2; out[14] = hz;
  return out;
}

/** True when boxes a and b overlap by more than eps along every separating axis. */
export function overlap(a, b, eps = 0) {
  const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
  // quick reject by bounding spheres
  const ra = Math.hypot(a[12], a[13], a[14]), rb = Math.hypot(b[12], b[13], b[14]);
  if (tx * tx + ty * ty + tz * tz > (ra + rb) * (ra + rb)) return false;
  const test = (x, y, z) => {
    const l = x * x + y * y + z * z;
    if (l < 1e-8) return true;
    const k = 1 / Math.sqrt(l);
    const d = Math.abs(tx * x + ty * y + tz * z);
    const r = a[12] * Math.abs(a[3] * x + a[4] * y + a[5] * z) + a[13] * Math.abs(a[6] * x + a[7] * y + a[8] * z) + a[14] * Math.abs(a[9] * x + a[10] * y + a[11] * z)
      + b[12] * Math.abs(b[3] * x + b[4] * y + b[5] * z) + b[13] * Math.abs(b[6] * x + b[7] * y + b[8] * z) + b[14] * Math.abs(b[9] * x + b[10] * y + b[11] * z);
    return (r - d) * k > eps;
  };
  for (let i = 3; i < 12; i += 3) if (!test(a[i], a[i + 1], a[i + 2]) || !test(b[i], b[i + 1], b[i + 2])) return false;
  for (let i = 3; i < 12; i += 3) {
    for (let j = 3; j < 12; j += 3) {
      if (!test(a[i + 1] * b[j + 2] - a[i + 2] * b[j + 1], a[i + 2] * b[j] - a[i] * b[j + 2], a[i] * b[j + 1] - a[i + 1] * b[j])) return false;
    }
  }
  return true;
}

/** Ground-plane overlap of two yawed rectangles: (x, z, yaw, half width along local x, half depth along local z). */
export function rect2(ax, az, aw, ahx, ahz, bx, bz, bw, bhx, bhz) {
  const dx = bx - ax, dz = bz - az;
  const r = Math.hypot(ahx, ahz) + Math.hypot(bhx, bhz);
  if (dx * dx + dz * dz > r * r) return false;
  const ac = Math.cos(aw), as = Math.sin(aw), bc = Math.cos(bw), bs = Math.sin(bw);
  // local x = (c, -s), local z = (s, c) in (x, z)
  const ok = (x, z) => {
    const d = Math.abs(dx * x + dz * z);
    return d < ahx * Math.abs(ac * x - as * z) + ahz * Math.abs(as * x + ac * z) + bhx * Math.abs(bc * x - bs * z) + bhz * Math.abs(bs * x + bc * z);
  };
  return ok(ac, -as) && ok(as, ac) && ok(bc, -bs) && ok(bs, bc);
}

/** Rectangle against a disc on the ground. */
export function rectDisc(ax, az, aw, ahx, ahz, x, z, r) {
  const dx = x - ax, dz = z - az, c = Math.cos(aw), s = Math.sin(aw);
  const lx = Math.max(0, Math.abs(dx * c - dz * s) - ahx), lz = Math.max(0, Math.abs(dx * s + dz * c) - ahz);
  return lx * lx + lz * lz < r * r;
}

/** How far along o + t·d the ray enters an oriented box, as a fraction of d; Infinity when it misses. */
export function rayObb(b, o, d) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const j = 3 + i * 3, ax = b[j], ay = b[j + 1], az = b[j + 2];
    const e = (b[0] - o.x) * ax + (b[1] - o.y) * ay + (b[2] - o.z) * az, f = d.x * ax + d.y * ay + d.z * az, h = b[12 + i];
    if (Math.abs(f) < 1e-6) { if (Math.abs(e) > h) return Infinity; continue; }
    const p = (e - h) / f, q = (e + h) / f;
    t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    if (t0 > t1) return Infinity;
  }
  return t0;
}

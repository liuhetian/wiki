/**
 * Block shapes as lofts along z. Every shape answers, for any z, "what does the cross-section look
 * like": a chain of points from the bottom-left corner over the top to the bottom-right corner.
 * Because the chain has the same number of points at every z, the block can be cut anywhere.
 *
 *   profile(z, out, s)  fills N × 6 floats [x, y, nx, ny, nz, columnTop]; s = -1|0|1 picks the side
 *                       to sample from at a vertical wall that faces z
 *   rows                [{ z, s, wall }] where the surface needs a row of vertices
 *   caps                chain indices used as columns when a cross-section is filled
 *   top(x, z)           surface height (0 outside), bottom(x, z) underside
 *   ridge(z)            highest point of the cross-section
 *   parts()             convex pieces as plane lists [nx,ny,nz,d], for the press tool's chunks
 */
const { sqrt, abs, max, min, cos, sin, PI, hypot } = Math;
const STRIDE = 6;
const lerp = (a, b, t) => a + (b - a) * t;

function base(W, H, L) {
  return { W, H, L, hw: W / 2, z0: -L / 2, z1: L / 2, towers: [], under: false, prism: false };
}

// rounded ends: how far the outline shrinks near the first and last slice
function endRound(sh, r) {
  const o = { e: 0, nz: 0 };
  return (z) => {
    const a = sh.z1 - z, b = z - sh.z0, d = min(a, b);
    if (d >= r) { o.e = 0; o.nz = 0; } else {
      const k = min(r, r - d);
      o.e = r - sqrt(max(0, r * r - k * k)); o.nz = (k / r) * (a < b ? 1 : -1);
    }
    return o;
  };
}
function smoothRows(sh, r, step) {
  const zs = [];
  for (let i = 0; i <= 5; i++) { const d = r * (1 - cos((i / 5) * PI / 2)); zs.push(sh.z0 + d, sh.z1 - d); }
  const n = Math.ceil((sh.L - 2 * r) / step);
  for (let i = 1; i < n; i++) zs.push(lerp(sh.z0 + r, sh.z1 - r, i / n));
  return zs.sort((a, b) => a - b).map((z) => ({ z, s: 0, wall: 0 }));
}

function box(W, H, L) {
  const sh = base(W, H, L), r = 0.13, end = endRound(sh, r);
  const SIDE = 9, ARC = 5, TOP = 84;
  sh.N = 2 * (SIDE + ARC) + TOP;
  sh.prism = true; sh.prismR = r;
  sh.rows = smoothRows(sh, r, 0.2);
  sh.caps = [];
  for (let i = SIDE - 1; i < sh.N - SIDE + 1; i++) sh.caps.push(i);
  sh.profile = (z, out) => {
    const { e, nz } = end(z), hw = W / 2 - e, h = H - e, k = sqrt(1 - nz * nz);
    let o = 0;
    const put = (x, y, nx, ny, top) => { out[o] = x; out[o + 1] = y; out[o + 2] = nx * k; out[o + 3] = ny * k; out[o + 4] = nz; out[o + 5] = top; o += STRIDE; };
    for (let i = 0; i < SIDE; i++) put(-hw, (h - r) * i / (SIDE - 1), -1, 0, h);
    for (let i = 0; i < ARC; i++) { const a = PI - (i + 0.5) / ARC * PI / 2; put(-hw + r + r * cos(a), h - r + r * sin(a), cos(a), sin(a), h); }
    for (let i = 0; i < TOP; i++) put(lerp(-hw + r, hw - r, i / (TOP - 1)), h, 0, 1, h);
    for (let i = 0; i < ARC; i++) { const a = PI / 2 - (i + 0.5) / ARC * PI / 2; put(hw - r + r * cos(a), h - r + r * sin(a), cos(a), sin(a), h); }
    for (let i = 0; i < SIDE; i++) put(hw, (h - r) * (1 - i / (SIDE - 1)), 1, 0, h);
  };
  sh.bottom = () => 0;
  sh.top = (x, z) => (abs(x) <= W / 2 && z >= sh.z0 && z <= sh.z1 ? H : 0);
  sh.ridge = (z) => (z >= sh.z0 && z <= sh.z1 ? H : 0);
  sh.halfWidth = () => W / 2;
  sh.parts = () => [[[1, 0, 0, W / 2], [-1, 0, 0, W / 2], [0, 1, 0, H], [0, -1, 0, 0], [0, 0, 1, sh.z1], [0, 0, -1, -sh.z0]]];
  return sh;
}

function roll(W, _H, L) {
  const R = W / 2, cy = R * 0.95;
  const sh = base(W, R + cy, L), r = 0.16, end = endRound(sh, r);
  sh.N = 121; sh.prism = true; sh.prismR = r; sh.under = true; sh.underRC = [R, cy];
  sh.rows = smoothRows(sh, r, 0.2);
  sh.caps = Array.from({ length: sh.N }, (_, i) => i);
  sh.profile = (z, out) => {
    const { e, nz } = end(z), rr = R - e, k = sqrt(1 - nz * nz);
    for (let i = 0, o = 0; i < sh.N; i++, o += STRIDE) {
      const a = PI * (1 - i / (sh.N - 1));
      out[o] = rr * cos(a); out[o + 1] = cy + rr * sin(a);
      out[o + 2] = cos(a) * k; out[o + 3] = sin(a) * k; out[o + 4] = nz; out[o + 5] = out[o + 1];
    }
  };
  sh.bottom = (x, z) => max(0, cy - sqrt(max(0, (R - end(z).e) ** 2 - x * x)));
  sh.top = (x, z) => (abs(x) < R && z >= sh.z0 && z <= sh.z1 ? cy + sqrt(R * R - x * x) : 0);
  sh.ridge = (z) => (z >= sh.z0 && z <= sh.z1 ? R + cy : 0);
  sh.halfWidth = (z, y) => sqrt(max(0, R * R - (y - cy) ** 2));
  sh.parts = () => {
    const p = [[0, 0, 1, sh.z1], [0, 0, -1, -sh.z0], [0, -1, 0, 0]];
    for (let i = 0; i < 22; i++) { const a = (i + 0.5) / 22 * PI * 2; p.push([cos(a), sin(a), 0, R * 0.995 + cy * sin(a)]); }
    return [p];
  };
  return sh;
}

/** Triangular cross-section that shrinks towards the back: each slice is smaller than the last. */
function pyramid(W, H, L) {
  const sh = base(W, H, L), g1 = 0.93 / L;
  const g = (z) => 1 - 0.93 * (sh.z1 - z) / L;
  const FL = 60, AP = 5;
  sh.N = FL * 2 + AP;
  sh.rows = [];
  for (let i = 0; i <= 32; i++) sh.rows.push({ z: lerp(sh.z0, sh.z1, i / 32), s: 0, wall: 0 });
  sh.caps = Array.from({ length: sh.N }, (_, i) => i);
  const hw = W / 2, ln = hypot(H, hw), sx = H / ln, sy = hw / ln; // outward normal of a flank in xy
  const kz = -(sy * H) * g1; // plane offset shrinks with g(z)
  const nl = hypot(1, kz);
  const ra = 0.1; // rounded apex
  sh.profile = (z, out) => {
    const s = g(min(sh.z1, max(sh.z0, z))), w = hw * s, h = H * s, r = min(ra, w * 0.2);
    const cyy = h - r / sy; // apex circle centre
    const tx = r * sx, ty = cyy + r * sy; // tangent point on the right flank
    let o = 0;
    const put = (x, y, nx, ny) => { out[o] = x; out[o + 1] = y; out[o + 2] = nx / nl; out[o + 3] = ny / nl; out[o + 4] = kz / nl; out[o + 5] = y; o += STRIDE; };
    for (let i = 0; i < FL; i++) { const t = i / (FL - 1); put(lerp(-w, -tx, t), lerp(0, ty, t), -sx, sy); }
    for (let i = 0; i < AP; i++) { const a = lerp(Math.atan2(sy, -sx), Math.atan2(sy, sx), (i + 1) / (AP + 1)); put(r * cos(a), cyy + r * sin(a), cos(a), sin(a)); }
    for (let i = 0; i < FL; i++) { const t = i / (FL - 1); put(lerp(tx, w, t), lerp(ty, 0, t), sx, sy); }
  };
  sh.bottom = () => 0;
  sh.top = (x, z) => (z < sh.z0 || z > sh.z1 ? 0 : max(0, H * (g(z) - abs(x) / hw)));
  sh.ridge = (z) => (z < sh.z0 || z > sh.z1 ? 0 : H * g(z) - 0.06);
  sh.halfWidth = (z, y) => max(0, hw * (g(z) - y / H));
  sh.parts = () => {
    const k0 = sy * H; // n·p <= k0 * g(z), g(z) = (1-0.93*z1/L) + g1*z
    const c = 1 - 0.93 * sh.z1 / L;
    return [[[sx, sy, -k0 * g1, k0 * c], [-sx, sy, -k0 * g1, k0 * c], [0, -1, 0, 0], [0, 0, 1, sh.z1], [0, 0, -1, -sh.z0]]];
  };
  return sh;
}

function dome(W, H, L) {
  const sh = base(W, H, L), hw = W / 2, c = L / 2;
  const s = (z) => sqrt(max(0, 1 - (z / c) ** 2));
  sh.N = 121;
  sh.rows = [];
  for (let i = 0; i <= 44; i++) sh.rows.push({ z: -c * cos(i / 44 * PI), s: 0, wall: 0 });
  sh.caps = Array.from({ length: sh.N }, (_, i) => i);
  sh.profile = (z, out) => {
    const k = s(z);
    for (let i = 0, o = 0; i < sh.N; i++, o += STRIDE) {
      const a = PI * (1 - i / (sh.N - 1)), x = hw * k * cos(a), y = H * k * sin(a);
      const nx = x / (hw * hw) + cos(a) * 1e-6, ny = y / (H * H) + sin(a) * 1e-6, nz = z / (c * c), l = hypot(nx, ny, nz);
      out[o] = x; out[o + 1] = y; out[o + 2] = nx / l; out[o + 3] = ny / l; out[o + 4] = nz / l; out[o + 5] = y;
    }
  };
  sh.bottom = () => 0;
  sh.top = (x, z) => H * sqrt(max(0, 1 - (z / c) ** 2 - (x / hw) ** 2));
  sh.ridge = (z) => H * s(z);
  sh.halfWidth = (z, y) => hw * sqrt(max(0, 1 - (z / c) ** 2 - (y / H) ** 2));
  sh.parts = () => {
    const p = [[0, -1, 0, 0]];
    for (let j = 0; j < 5; j++) {
      const n = [12, 11, 9, 6, 1][j], el = [0.08, 0.42, 0.78, 1.14, PI / 2][j];
      for (let i = 0; i < n; i++) {
        const az = (i + j * 0.5) / n * PI * 2, ux = cos(az) * cos(el), uy = sin(el), uz = sin(az) * cos(el);
        // tangent plane of the ellipsoid at the point in direction u (in its unit-sphere space)
        const nx = ux / hw, ny = uy / H, nz = uz / c, l = hypot(nx, ny, nz);
        p.push([nx / l, ny / l, nz / l, 0.985 / l]);
      }
    }
    return [p];
  };
  return sh;
}

/** A moulded sandcastle: plinth, hall with battlements, four corner towers and a keep. */
export const CASTLE = { plinthH: 0.36, hallX: 1.65, hallZ: 2.2, hallH: 1.42, tr: 0.62, tx: 1.65, tz: 2.0, tRoof: 2.1, tTop: 2.4, kr: 0.98, kRoof: 2.92, kTop: 3.25 };
function castle(W, _H, L) {
  const C = CASTLE, sh = base(W, C.kTop, L), pw = W / 2, pl = L / 2;
  const tooth = (u) => { const a = abs(u); return a < 0.2 || a > 0.5; };
  const crown = (ux, uz, roof, topY) => (tooth(ux) && tooth(uz) && !(abs(ux) < 0.2 && abs(uz) < 0.2) ? topY : roof);
  const height = (x, z) => {
    const ax = abs(x), az = abs(z);
    let h = 0;
    if (ax <= pw && az <= pl) h = C.plinthH;
    if (ax <= C.hallX && az <= C.hallZ) {
      h = C.hallH;
      if (az > 1.95 && (ax < 0.2 || (ax > 0.5 && ax < 0.8))) h = C.hallH + 0.27;
      if (ax > 1.42 && (az < 0.28 || (az > 0.62 && az < 1.02))) h = C.hallH + 0.27;
    }
    let ux = (ax - C.tx) / C.tr, uz = (az - C.tz) / C.tr;
    if (ux * ux + uz * uz < 1) h = crown(ux, uz, C.tRoof, C.tTop);
    ux = x / C.kr; uz = z / C.kr;
    if (ux * ux + uz * uz < 1) h = crown(ux, uz, C.kRoof, C.kTop);
    return h;
  };
  // x of every vertical wall at depth z, left to right; order never changes, some may coincide
  const M = [-1, -0.5, -0.2, 0.2, 0.5, 1], FM = [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8];
  const X = new Float64Array(24), NX = new Float64Array(24), NZ = new Float64Array(24), RD = new Uint8Array(24);
  const breaks = (z) => {
    const az = abs(z), sg = Math.sign(z) || 1;
    const dt = az - C.tz, ht = sqrt(max(0, C.tr * C.tr - dt * dt));
    const hk = sqrt(max(0, C.kr * C.kr - z * z));
    const mid = min(1, max(0, (az - C.kr) / (1.9 - C.kr)));
    X[0] = -pw; NX[0] = -1; NZ[0] = 0;
    const t = M.map((m) => min(ht, max(-ht, m * C.tr)));
    for (let i = 0; i < 3; i++) { X[1 + i] = -C.tx + t[i]; X[5 + i] = -C.tx + t[3 + i]; NX[1 + i] = NX[5 + i] = 1; NZ[1 + i] = NZ[5 + i] = 0; }
    NX[1] = -ht / C.tr; NX[7] = ht / C.tr; NZ[1] = NZ[7] = dt / C.tr * sg;
    X[4] = -C.hallX; NX[4] = -1; NZ[4] = 0;
    const atT = abs(dt) < C.tr + 5e-4, atK = az < C.kr + 5e-4; // includes the row just past the tip of a tower
    X[8] = atT ? X[7] : -1.42; NX[8] = 1; NZ[8] = 0;
    for (let i = 0; i < 6; i++) {
      const k = min(hk, max(-hk, M[i] * C.kr));
      X[9 + i] = lerp(k, FM[i], mid); NX[9 + i] = 1; NZ[9 + i] = 0;
    }
    if (hk > 0) { NX[9] = -hk / C.kr; NX[14] = hk / C.kr; NZ[9] = NZ[14] = z / C.kr; }
    // battlement edges squeezed against the rim of a tower are part of its round wall
    RD.fill(0);
    const rim = (from, to, edge) => { for (let i = from; i <= to; i++) if (abs(X[i] - X[edge]) < 1e-6) { RD[i] = 1; NX[i] = NX[edge]; NZ[i] = NZ[edge]; } };
    if (atT && ht === 0) { NX[1] = NX[7] = 0; NZ[1] = NZ[7] = Math.sign(dt) * sg; }
    if (atK && hk === 0) { NX[9] = NX[14] = 0; NZ[9] = NZ[14] = sg; }
    if (atT) { rim(1, 3, 1); rim(5, 7, 7); if (RD[7] && abs(X[8] - X[7]) < 1e-6) { RD[8] = 1; NX[8] = NX[7]; NZ[8] = NZ[7]; } }
    if (atK) { rim(9, 11, 9); rim(12, 14, 14); }
    for (let i = 0; i < 9; i++) { X[23 - i] = -X[i]; NX[23 - i] = -NX[i]; NZ[23 - i] = NZ[i]; RD[23 - i] = RD[i]; }
  };
  const S = 7; // subdivisions per flat top, enough for the wavy knife
  sh.N = 23 * (S + 1) + 24 * 2;
  sh.profile = (z, out, side = 0) => {
    const zz = z + side * 1e-4;
    breaks(zz);
    let o = 0, prev = 0;
    for (let k = 0; k < 24; k++) {
      const h = k < 23 ? height((X[k] + X[k + 1]) / 2, zz) : 0;
      const hh = X[k + 1] - X[k] < 1e-6 && k < 23 ? prev : h; // zero-width interval keeps the level
      const dir = hh > prev ? -1 : 1; // the wall faces its lower side
      const round = RD[k];
      const nx = round ? NX[k] : dir;
      const nz = round ? NZ[k] : 0;
      const top = max(prev, hh);
      out[o] = X[k]; out[o + 1] = prev; out[o + 2] = nx; out[o + 3] = 0; out[o + 4] = nz; out[o + 5] = top; o += STRIDE;
      out[o] = X[k]; out[o + 1] = hh; out[o + 2] = nx; out[o + 3] = 0; out[o + 4] = nz; out[o + 5] = top; o += STRIDE;
      if (k < 23) for (let i = 0; i <= S; i++) { out[o] = lerp(X[k], X[k + 1], i / S); out[o + 1] = hh; out[o + 2] = 0; out[o + 3] = 1; out[o + 4] = 0; out[o + 5] = hh; o += STRIDE; }
      prev = hh;
    }
  };
  sh.caps = [];
  for (let k = 0; k < 23; k++) for (let i = 0; i <= S; i++) sh.caps.push(k * (S + 3) + 2 + i);
  const smooth = [], walls = [];
  for (const sg of [-1, 1]) {
    for (let i = 1; i < 14; i++) smooth.push(sg * (C.tz + C.tr * cos(i / 14 * PI)));
    for (const m of [0.2, 0.5]) walls.push(sg * (C.tz + m * C.tr), sg * (C.tz - m * C.tr), sg * m * C.kr);
    walls.push(sg * C.hallZ, sg * 1.95, sg * 0.28, sg * 0.62, sg * 1.02);
    smooth.push(sg * (C.tz + C.tr - 1e-5), sg * (C.tz - C.tr + 1e-5), sg * (C.tz + C.tr + 1e-5), sg * (C.tz - C.tr - 1e-5), sg * (C.kr - 1e-5), sg * (C.kr + 1e-5));
  }
  for (let i = 1; i < 18; i++) smooth.push(C.kr * cos(i / 18 * PI));
  sh.rows = smooth.map((z) => ({ z, s: 0, wall: 0 }));
  // where a battlement's side meets the rim: one row on each side keeps its corner upright
  for (const m of [0.2, 0.5]) for (const sg of [-1, 1]) {
    const d = sqrt(1 - m * m);
    for (const z of [sg * d * C.kr, C.tz + sg * d * C.tr, -C.tz + sg * d * C.tr]) sh.rows.push({ z, s: -1, wall: 0, o: 0 }, { z, s: 1, wall: 0, o: 1 });
  }
  for (const z of walls) sh.rows.push({ z, s: -1, wall: 0, o: 0 }, { z, s: -1, wall: 1, o: 1 }, { z, s: 1, wall: 1, o: 2 }, { z, s: 1, wall: 0, o: 3 });
  sh.rows.push({ z: sh.z0, s: 1, wall: 0 }, { z: sh.z1, s: -1, wall: 0 });
  sh.rows.sort((a, b) => a.z - b.z || (a.o ?? 0) - (b.o ?? 0));
  sh.towers = [
    { x: -C.tx, z: C.tz, r: C.tr, h: C.tRoof }, { x: C.tx, z: C.tz, r: C.tr, h: C.tRoof },
    { x: 0, z: 0, r: C.kr, h: C.kRoof },
    { x: -C.tx, z: -C.tz, r: C.tr, h: C.tRoof }, { x: C.tx, z: -C.tz, r: C.tr, h: C.tRoof },
  ];
  sh.bottom = () => 0;
  sh.top = height;
  sh.ridge = (z) => {
    const az = abs(z);
    if (az > pl) return 0;
    let h = C.plinthH;
    if (az < C.hallZ) h = C.hallH + (az > 1.95 ? 0.27 : 0);
    if (abs(az - C.tz) < C.tr) h = C.tTop;
    if (az < C.kr) h = C.kTop;
    return h;
  };
  sh.halfWidth = (z, y) => {
    let w = 0;
    for (let x = pw; x > 0; x -= 0.06) if (height(x, z) > y) { w = x; break; }
    return w;
  };
  sh.parts = () => {
    const boxOf = (hx, hz, y0, y1) => [[1, 0, 0, hx], [-1, 0, 0, hx], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, hz], [0, 0, -1, hz]];
    const list = [boxOf(pw, pl, 0, C.plinthH), boxOf(C.hallX, C.hallZ, C.plinthH, C.hallH)];
    for (const t of sh.towers) {
      const p = [[0, 1, 0, t.h], [0, -1, 0, -C.plinthH]];
      if (t.x === 0) p[1] = [0, -1, 0, -C.hallH];
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; p.push([cos(a), 0, sin(a), t.r * 0.985 + t.x * cos(a) + t.z * sin(a)]); }
      list.push(p);
    }
    return list;
  };
  return sh;
}

const MAKE = { box, roll, pyramid, dome, castle };
export function makeShape(def) {
  const sh = MAKE[def.shape](def.W, def.H, def.L);
  sh.kind = def.shape;
  sh.dims = { hw: sh.hw, H: sh.H, z0: sh.z0, z1: sh.z1 };
  return sh;
}
export { STRIDE };

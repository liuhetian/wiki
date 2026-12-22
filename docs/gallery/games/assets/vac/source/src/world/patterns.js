import { BEAN_R } from './beans.js';
import { CYAN, MAGENTA, GREEN, AMBER, VIOLET, WHITE } from '../palette.js';

// Each pattern returns points [x, z, colour, y?] around the origin; the room turns, places and
// filters them. Spacing is a little over a bean's diameter so single beads stay readable.
export const S = 0.262;

/** Colour families: a main colour and two to mix in, so neighbouring shapes differ. */
const FAMILY = {
  [CYAN]: [CYAN, WHITE, VIOLET], [MAGENTA]: [MAGENTA, VIOLET, WHITE], [GREEN]: [GREEN, AMBER, WHITE],
  [AMBER]: [AMBER, MAGENTA, WHITE], [VIOLET]: [VIOLET, CYAN, MAGENTA], [WHITE]: [WHITE, AMBER, CYAN],
};
const ALL = [CYAN, MAGENTA, GREEN, AMBER, VIOLET, WHITE];

export function mixer(r, main) {
  const f = FAMILY[main];
  return () => { const u = r.next(); return u < 0.89 ? f[0] : u < 0.95 ? f[1] : f[2]; };
}

/** Walk a polyline and drop rows of beans along it. */
function along(pts, rows, color, gap = S) {
  const out = [];
  let carry = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    let s = carry;
    for (; s < L; s += gap) {
      for (let k = 0; k < rows; k++) {
        const o = (k - (rows - 1) / 2) * gap * 0.92, shift = (k % 2) * gap * 0.5;
        out.push([ax + ux * (s + shift) - uz * o, az + uz * (s + shift) + ux * o, color(i / (pts.length - 1), k)]);
      }
    }
    carry = s - L;
  }
  return out;
}

const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/**
 * Round heap: close-packed layers, each bead sitting in the hollows of the layer below. The fifth
 * value is how deep the bead is buried (0 on the surface), for shading.
 */
export function heap(r, main, radius = 2.2, squash = 1) {
  const c = mixer(r, main), out = [], ph = r.float(0, 6);
  const layers = Math.max(3, Math.round(radius * 3.0));
  const edge = (l, a) => radius * Math.pow(1 - l / layers, 0.72) * (0.93 + 0.05 * Math.sin(a * 3 + ph) + 0.05 * Math.sin(a * 7 + ph * 2.3));
  const row = S * 0.866;
  for (let l = 0; l < layers; l++) {
    const n = Math.ceil(radius / row) + 1, ox = (l % 3) * S * 0.5, oz = (l % 3) * S * 0.2887;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i + (j & 1) * 0.5) * S + ox - S * 0.5, z = (j * row + oz) * squash;
      const d = Math.hypot(x, z / squash), a = Math.atan2(z, x);
      if (d > edge(l, a)) continue;
      const over = l + 1 < layers ? edge(l + 1, a) - d : -1;
      // deep inside nobody ever sees them: leave those out, the room needs its beans elsewhere
      if (over > 0.6 && l + 2 < layers && edge(l + 2, a) - d > 0.3) continue;
      out.push([x + r.float(-0.02, 0.02), z + r.float(-0.02, 0.02), c(), BEAN_R + l * 0.205, Math.min(1, Math.max(0, over + 0.07) * 3.2 + 0.42 * (1 - l / (layers - 1)))]);
    }
  }
  return out;
}

/** A straight or bent band; `pts` in room space. */
export function band(r, main, pts, rows = 4) { const c = mixer(r, main); return along(pts, rows, c); }

export function spiral(r, main, radius = 3, turns = 2.6) {
  const second = r.pick(ALL);
  return along(curve(140, (t) => { const a = t * turns * Math.PI * 2, q = 0.35 + (radius - 0.35) * t; return [Math.cos(a) * q, Math.sin(a) * q]; }), 3,
    (t, k) => (k ? main : t > 0.5 ? second : main));
}

export function rings(r, main, radius = 2.6) {
  const f = FAMILY[main], out = [];
  let i = 0;
  for (let q = radius; q > 0.5; q -= 1.05) { const c = f[i++ % 3]; out.push(...along(curve(64, (t) => [Math.cos(t * 6.2832) * q, Math.sin(t * 6.2832) * q]), 3, () => c)); }
  return out;
}

/** Chevrons that point along +z (the room turns them toward the door). */
export function arrows(r, main, n = 3) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = i * 1.5 - (n - 1) * 0.75;
    out.push(...along([[-1.6, z - 1], [0, z + 0.4], [1.6, z - 1]], 3, () => (i === n - 1 ? WHITE : main)));
  }
  return out;
}

/** A row of paw prints: a pad and four round toes each, left and right in turn. */
export function paws(r, main, pts) {
  const out = [];
  let side = 1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let s = 0.6; s < L - 0.3; s += 1.75) {
      side = -side;
      const cx = ax + ux * s - uz * side * 0.66, cz = az + uz * s + ux * side * 0.66;
      const disc = (f0, o0, rf, ro, c) => {
        const n = Math.ceil(Math.max(rf, ro) / S) + 1;
        for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
          const o = (k + (j & 1) * 0.5) * S, f = j * S * 0.866;
          if ((f / rf) ** 2 + (o / ro) ** 2 > 1) continue;
          out.push([cx + ux * (f0 + f) - uz * (o0 + o), cz + uz * (f0 + f) + ux * (o0 + o), c]);
        }
      };
      disc(-0.2, 0, 0.42, 0.56, main);
      for (const [f, o] of [[0.32, -0.66], [0.62, -0.24], [0.62, 0.24], [0.32, 0.66]]) disc(f, o, 0.2, 0.2, WHITE);
    }
  }
  return out;
}

/** Beans thrown out of a tipped jar: a fan along +z, dense at the mouth. */
export function spill(r, main, length = 6, open = 0.62) {
  const c = mixer(r, main), out = [], used = [];
  for (let i = 0; i < 1700 && out.length < 430; i++) {
    const t = Math.pow(r.next(), 0.72), a = (r.next() + r.next() - 1) * open;
    const q = 0.3 + t * length, x = Math.sin(a) * q, z = Math.cos(a) * q;
    if (used.some(([ux, uz]) => (ux - x) ** 2 + (uz - z) ** 2 < 0.046)) continue;
    used.push([x, z]);
    out.push([x, z, c()]);
  }
  return out;
}

/** Filled picture from an implicit shape; the rim gets its own colour. */
function picture(inside, size, fill, rim) {
  const out = [];
  const n = Math.ceil(size / S);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = (i + (j & 1) * 0.5) * S, z = j * 0.87 * S;
    const d = inside(x / size, -z / size); // pictures are drawn with "up" = away from the camera
    if (d > 0) continue;
    const c = typeof fill === 'function' ? fill(x / size, -z / size) : fill;
    out.push([x, z, d > -0.085 ? rim : c]);
  }
  return out;
}

export const star = (r, size = 3.1) => picture((x, y) => {
  const a = Math.atan2(x, y), q = Math.hypot(x, y), k = Math.PI / 5;
  const m = Math.abs(((a % (2 * k)) + 2 * k) % (2 * k) - k) / k; // 0 in the notch, 1 at the tip
  return q - (0.42 + 0.56 * m ** 1.35);
}, size, AMBER, WHITE);

export const heart = (r, size = 3.5) => picture((x, y) => {
  // two discs on top of a wedge, with a real notch between them
  const X = Math.abs(x), Y = y + 0.08;
  const lobe = Math.hypot(X - 0.43, Y - 0.3) - 0.47;
  const wedge = Math.max((X * 0.74 + (-Y + 0.04) * 0.67) - 0.62, Y - (X < 0.5 ? 0.16 : 0.06), -Y - 0.98);
  const notch = 0.1 + (0.72 - Y) * 0.16 - X;
  if (Y < 0.11 && Y > -0.8 && X < 0.45 * (Y + 0.9)) return -0.3; // well inside, whatever the seams say
  return Math.max(Math.min(lobe, wedge), Y > 0.17 ? notch : -1);
}, size, MAGENTA, WHITE);

export const fish = (r, size = 3.6) => picture((x, y) => {
  const body = Math.hypot((x + 0.16) / 0.72, y / 0.42) - 1;
  const t = (x - 0.42) / 0.5;
  const tail = t > 0 && t < 1 ? Math.abs(y) - t * 0.46 : 1;
  const eye = Math.hypot(x + 0.5, y - 0.1) - 0.085;
  return Math.max(Math.min(body, tail), -eye);
}, size, (x) => (Math.sin(x * 14) > 0.35 ? CYAN : VIOLET), CYAN);

export const moon = (r, size = 2.8) => picture((x, y) => Math.max(Math.hypot(x, y) - 0.95, 0.86 - Math.hypot(x - 0.46, y - 0.22)), size, AMBER, WHITE);

export const note = (r, size = 2.9) => picture((x, y) => {
  const a = Math.hypot((x + 0.55) / 1.2, y + 0.62) - 0.27, b = Math.hypot((x - 0.45) / 1.2, y + 0.42) - 0.27;
  const s1 = Math.max(Math.abs(x + 0.3) - 0.08, Math.abs(y - 0.1) - 0.72), s2 = Math.max(Math.abs(x - 0.7) - 0.08, Math.abs(y - 0.25) - 0.67);
  const bar = Math.max(Math.abs(x - 0.2) - 0.56, Math.abs(y - 0.76 - (x - 0.2) * 0.2) - 0.14);
  return Math.min(a, b, s1, s2, bar);
}, size, CYAN, GREEN);

/** A cat's face: round head, two pointed ears, big eyes, a pink nose. */
export const face = (r, size = 3.2) => {
  const eye = r.pick([GREEN, AMBER, CYAN]);
  return picture((x, y) => {
    const X = Math.abs(x), head = (Math.hypot(x / 0.9, (y + 0.16) / 0.7) - 1) * 0.75;
    const t = X > 0.64 ? (X - 0.64) / 0.22 : (0.64 - X) / 0.42;
    const ear = t < 1 && y > 0.1 ? (y - (0.98 - 0.6 * t)) * 0.6 : 1;
    return Math.min(head, ear);
  }, size, (x, y) => {
    const X = Math.abs(x);
    if (Math.hypot((X - 0.38) / 0.85, y + 0.02) < 0.185) return X > 0.3 && X < 0.46 && Math.abs(y + 0.02) < 0.13 ? WHITE : eye;
    if (X < 0.13 && y < -0.28 && y > -0.42) return MAGENTA;
    return VIOLET;
  }, WHITE);
};

/** Five petals around a bright middle. */
export const flower = (r, size = 2.9) => {
  const petal = r.pick([MAGENTA, CYAN, VIOLET]);
  return picture((x, y) => { const a = Math.atan2(x, y), q = Math.hypot(x, y); return q - (0.62 + 0.34 * Math.cos(a * 5)); }, size, (x, y) => (Math.hypot(x, y) < 0.32 ? AMBER : petal), WHITE);
};

export const PICTURES = { star, heart, fish, moon, note, face, flower };

import * as THREE from 'three';
import { BORDER, CELL_D, CELL_W, DONE_R, STITCH } from '../config.js';
import { GLSL_CLOTH, GLSL_NOISE } from '../core/glsl.js';
import { GH, GW } from '../art/grid.js';

const f = (v) => v.toFixed(5);

const FRAG = /* glsl */ `
varying vec2 vCell;      // cloth coordinates in this cell
varying vec3 vPath;      // strip position and slope angle
uniform sampler2D uPat;  // stitch chart: colour, alpha = has a stitch
uniform sampler2D uLin;  // outlines, number and corner motifs (premultiplied)
uniform vec3 uBase, uDark, uThread, uCheck, uRaw, uRawLine;
uniform float uStyle;
uniform float uDye;      // rows coloured so far
uniform float uLoop;     // 0..1 the border lighting up, 1 = fully coloured
uniform float uFlash;    // pulse on spots that still need ironing
uniform vec2 uLight;     // horizontal direction toward the light

const vec2 GRID = vec2(${GW}.0, ${GH}.0);
const float ST = ${f(STITCH)};
const vec3 MUSTARD = vec3(0.745, 0.445, 0.045);

vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }

// ---- cross stitch. q: -0.5..0.5 inside one square. Returns gradient xy, height, coverage.
vec4 arm(vec2 q, vec2 d, float w, float aa, out float ply) {
  float s = dot(q, d), t = dot(q, vec2(-d.y, d.x));
  float ww = w * (1.0 - 0.26 * smoothstep(0.25, 0.66, abs(s)));
  float e = max(abs(s) - 0.56, 0.0);
  float r = length(vec2(e, t)) / ww;
  float c = 1.0 - smoothstep(1.0 - aa / ww, 1.0 + aa / ww, r);
  float prof = sqrt(max(0.0, 1.0 - min(r * r, 0.94)));
  float bow = 1.0 - 0.9 * s * s;
  float tw = t / ww;
  ply = sin((s * 4.4 + t * sign(d.y) * 4.6) * 6.28318) * (0.55 + 0.45 * abs(tw)) - 1.1 * exp(-tw * tw * 38.0);
  // the two strands each bulge on their own
  float tt = tw * (1.0 - 0.75 * exp(-tw * tw * 22.0));
  vec2 g = vec2(-d.y, d.x) * (-(tt / ww) / prof * bow) + d * (-1.8 * s * prof);
  return vec4(g, prof * bow, c);
}

float armCover(vec2 q, float w) {
  float a = abs(q.x - q.y) * 0.7071, b = abs(q.x + q.y) * 0.7071;
  float ww = w * (1.0 - 0.26 * smoothstep(0.25, 0.66, length(q)));
  return 1.0 - smoothstep(ww * 0.7, ww * 1.5, min(a, b));
}

float dyeAt(vec2 ip) { ip = clamp(ip, vec2(0.0), GRID - 1.0); return clamp((uDye - ip.y - ip.x / GRID.x * 1.6) / 1.5, 0.0, 1.0); }

// ---- running stitch frame. Returns coverage, signed across, along-phase, perimeter 0..1
vec4 frameStitch(vec2 p, float aa) {
  vec2 b = vec2(${f(BORDER.hx)}, ${f(BORDER.hz)});
  vec2 q = abs(p) - b;
  bool vert = q.x > q.y;
  float across = vert ? q.x : q.y;
  float along = vert ? p.y : p.x;
  float len = vert ? b.y : b.x;
  float n = floor(len * 2.0 / 0.62);
  float per = len * 2.0 / n;
  float k = (along + len) / per;
  float ph = (fract(k) - 0.5) * per;
  float e = max(abs(ph) - per * 0.28, 0.0);
  float d = length(vec2(e, across)) ;
  float w = 0.062;
  float c = (1.0 - smoothstep(w - aa, w + aa, d)) * step(abs(along), len);
  // the number interrupts the frame near the lower right corner
  float mid = along - ph; // whole stitches only
  if (!vert && p.y > 0.0 && mid > 4.95 && mid < 7.75) c = 0.0;
  float total = 4.0 * (b.x + b.y);
  float s; // clockwise from the top left
  if (!vert) s = p.y < 0.0 ? along + b.x : 2.0 * b.x + 2.0 * b.y + (b.x - along);
  else s = p.x > 0.0 ? 2.0 * b.x + along + b.y : 4.0 * b.x + 2.0 * b.y + (b.y - along);
  return vec4(c, across / w, ph / per, s / total);
}

struct Cloth { vec3 col; vec2 grad; float ao; float shade; float rough; float alpha; };

Cloth clothSurface(vec2 p) {
  Cloth o;
  vec2 w = vec2(p.x + uCellX, p.y);
  vec2 muv = p / CELL + 0.5;
  vec2 mk = textureLod(uMk, muv, 0.0).rg;
  float r = mk.r;
  float px = max(length(dFdx(p)), length(dFdy(p))); // world units per pixel
  float sd = soleDist(w).x;
  float roll = rollAmt(w.x);

  // --- big shape: slope, hollows, soft self shadow
  float h = 0.0;
  vec2 g = vec2(0.0);
  o.ao = 1.0; o.shade = 1.0;
  if (r > 0.12 || sd < 2.2) {
    float e = 0.07;
    h = clothHeight(p);
    g = (vec2(clothHeight(p + vec2(e, 0)), clothHeight(p + vec2(0, e))) - h) / e;
#if QUALITY > 0
    float e2 = 0.34;
    float m = (clothHeight(p + vec2(e2, e2)) + clothHeight(p + vec2(-e2, e2)) + clothHeight(p + vec2(e2, -e2)) + clothHeight(p - vec2(e2, e2))) * 0.25;
    o.ao = clamp(1.0 - (m - h) * 2.6, 0.45, 1.12);
#endif
#if QUALITY > 1
    float sh = 0.0;
    for (int i = 1; i < 4; i++) {
      float t = 0.15 * float(i) * (1.0 + 0.5 * float(i));
      sh = max(sh, (clothHeight(p + uLight * t) - h - t * 0.82) / (0.12 + t * 0.35));
    }
    o.shade = 1.0 - 0.62 * smoothstep(0.0, 0.8, sh);
#endif
  }
  float flatK = 1.0 - smoothstep(0.1, 0.8, r);

  // --- weave
  const float PITCH = ${f(STITCH / 4)};
  vec2 q = p / PITCH;
  vec2 iq = floor(q), fq = q - iq - 0.5;
  float lod = 1.0 - smoothstep(0.10, 0.46, px / PITCH);
  float warp = uStyle == 1.0 ? step(1.0, mod(iq.x + iq.y, 3.0)) : mod(iq.x + iq.y, 2.0);
  // slubs: single threads that run a little thick or pale for a while
  float sx = vnoise(vec2(iq.x * 0.73 + uCellX * 0.0, p.y * 0.55)) - 0.5;
  float sy = vnoise(vec2(p.x * 0.55 + 31.0, iq.y * 0.73)) - 0.5;
  float slub = mix(sy, sx, warp);
  float crispness = mix(0.40, 1.0, flatK);
  // the thread on top at this crossing: 'ta' across it, 'tl' along it; it bulges and dives under at both ends
  float ta = mix(fq.y, fq.x, warp), tl = mix(fq.x, fq.y, warp);
  float tw = 0.485 - 0.34 * tl * tl + slub * 0.05;
  float tk = ta / tw;
  float over = 1.0 - smoothstep(0.86, 1.08, abs(tk));
  float round_ = sqrt(max(0.06, 1.0 - tk * tk * 0.92));
  vec2 tg = vec2(tk / round_ * 0.62, tl * 1.5) * over;
  vec2 wg = mix(tg.yx, tg, warp);
  float fibre = vnoise(vec2(ta * 11.0 + iq.x * 7.0, tl * 2.6 + iq.y * 5.0)) - 0.5;
  float thread = (0.80 + 0.30 * round_) * (1.0 - 0.5 * tl * tl) * mix(0.60, 1.0, over) + fibre * 0.10;
  vec3 base = uBase;
  if (uStyle == 1.0) base = mix(uBase * 1.75 + 0.05, uBase * 0.86, warp * lod + 0.72 * (1.0 - lod));
  if (uStyle == 2.0) {
    vec2 ck = step(0.5, fract(p / (ST * 6.0) + 0.25));
    float a = (ck.x + ck.y) * 0.5;
    a = mix(a, ck.x * warp + ck.y * (1.0 - warp), lod * 0.5);
    base = mix(uBase, uCheck, a * 0.62);
  }
  float streak = sx + sy;
  vec3 col = base * (1.0 + slub * 0.20 * lod + streak * 0.07);
  col *= mix(1.0, thread * 1.07, lod * crispness);
  // creased cloth is duller and a touch darker; pressed cloth is bright and even
  vec3 dull = mix(uDark / uBase, vec3(1.0), 0.30);
  col *= mix(dull, vec3(1.04, 1.04, 1.035), flatK);
  col = mix(col, col * (uDark / uBase), clamp((1.0 - o.ao) * 1.1, 0.0, 0.75));
  col *= 1.0 + mk.g * vec3(0.05, 0.035, 0.0);
  g -= wg * 0.40 * lod * crispness;
  o.rough = 0.95;

  // hem along both edges, flat seam between the cells
  float ez = CELL.y * 0.5 - abs(p.y);
  // cut with pinking shears: a fine zigzag edge
  o.alpha = smoothstep(-px, px, ez - abs(fract(p.x / 0.19) - 0.5) * 0.19);
  g.y -= sign(p.y) * 0.9 * smoothstep(0.10, 0.0, ez);
  // the turned hem: a soft ridge held by a row of small machine stitches
  g.y += sign(p.y) * 0.75 * smoothstep(0.08, 0.0, abs(ez - 0.36));
  col *= 1.0 + 0.04 * smoothstep(0.38, 0.34, ez);
  {
    float k = p.x / 0.21;
    float ph = (fract(k) - 0.5) * 0.21;
    float d = length(vec2(max(abs(ph) - 0.06, 0.0), ez - 0.30));
    float sew = 1.0 - smoothstep(0.018, 0.018 + px * 1.1, d);
    float dim = smoothstep(0.045, 0.0, abs(ez - 0.30)) * 0.10;
    col *= 1.0 - dim;
    col = mix(col, mix(uRaw * 0.80, uThread, 0.30), sew * 0.85);
  }
  float exx = CELL.x * 0.5 - abs(p.x);
  col *= 1.0 - 0.30 * smoothstep(0.045, 0.0, exx);
  g.x += sign(p.x) * 0.9 * smoothstep(0.16, 0.0, exx);
  {
    // pairs of small stitches either side of the seam
    float k = p.y / 0.3;
    float ph = (fract(k) - 0.5) * 0.3;
    float d = length(vec2(max(abs(ph) - 0.075, 0.0), exx - 0.2));
    float c = 1.0 - smoothstep(0.028, 0.028 + px * 1.2, d);
    col = mix(col, mix(base * 0.72, uThread, 0.35), c);
  }

  // --- cross stitches
  vec2 gp = p / ST + GRID * 0.5;
  vec2 ip = floor(gp);
  float gpx = px / ST;
  if (ip.x >= -1.0 && ip.y >= -1.0 && ip.x <= GRID.x && ip.y <= GRID.y) {
    // shadow cast by strands up-light of this point
    vec2 gs = gp + uLight * 0.13;
    vec2 is = floor(gs);
    vec4 ps = all(greaterThanEqual(is, vec2(0.0))) && all(lessThan(is, GRID)) ? texelFetch(uPat, ivec2(is), 0) : vec4(0.0);
    float ks = dyeAt(is);
    float near = 1.0 - smoothstep(0.35, 0.8, gpx);
    float shd = ps.a > 0.1 ? armCover(gs - is - 0.5, 0.2) * near : 0.0;
    col *= 1.0 - shd * mix(0.16, 0.36, ks);
    if (ip.x >= 0.0 && ip.y >= 0.0 && ip.x < GRID.x && ip.y < GRID.y) {
      vec4 pt = texelFetch(uPat, ivec2(ip), 0);
      if (pt.a > 0.1) {
        float k = dyeAt(ip);
        float kk = smoothstep(0.0, 0.45, k);
        float pop = sin(clamp(k, 0.0, 1.0) * 3.14159);
        vec2 qq = gp - ip - 0.5;
        float jit = hash12(ip + 3.7) - 0.5;
        float W = 0.182 * (1.0 + 0.32 * pop + 0.10 * jit);
        float aa = max(gpx * 0.75, 0.012);
        float pl1, pl2;
        vec4 a1 = arm(qq, vec2(0.7071, -0.7071), W, aa, pl1);
        vec4 a2 = arm(qq, vec2(0.7071, 0.7071), W, aa, pl2);
        // second arm lies over the first
        float top = a2.w;
        float cov = max(a1.w, a2.w);
        vec2 gg = mix(a1.xy, a2.xy, top);
        float hh = mix(a1.z * (1.0 - 0.35 * armCover(qq, W) * 0.0), a2.z, top);
        float pl = mix(pl1, pl2, top) * near;
        vec3 tc = pt.rgb;
        float lum = dot(tc, vec3(0.3, 0.55, 0.15));
        // before colouring: cloth-coloured thread, only a hint of the tones to come
        vec3 raw = uRaw * mix(0.80, 1.07, smoothstep(0.02, 0.55, lum)) * mix(0.84, 1.05, flatK);
        vec3 th = mix(raw, tc * (1.0 + 0.07 * jit), kk);
        th *= 1.0 + 0.30 * pop;
        th *= mix(1.0, 0.80 + 0.26 * hh, near) * (1.0 + 0.15 * pl);
        th *= 1.0 - 0.16 * (1.0 - top) * near; // lower arm a bit darker
        // the ends dive into the holes at the corners of the square: that is what makes it an ×
        float hole = 1.0 - smoothstep(0.02, 0.24, length(abs(qq) - 0.5));
        th *= 1.0 - 0.42 * hole * near;
        // the gaps between strands take on some thread colour, so the picture reads as a whole
        col = mix(col, mix(col * 0.97, tc * 0.58, kk * mix(0.93, 0.74, smoothstep(0.02, 0.35, lum))), 1.0);
        float full = smoothstep(0.35, 0.9, gpx); // far away: plain average
        cov = mix(cov, 0.8, full);
        col = mix(col, th, cov);
        g = mix(g, g * 0.8 + gg * mix(0.42, 0.62, kk) * 0.16 * near, cov);
        o.ao = mix(o.ao, 1.0, cov * 0.3);
      }
    }
  }

  // --- running stitch frame
  {
    vec4 fs = frameStitch(p, px * 0.8);
    float lit = smoothstep(fs.w - 0.0, fs.w + 0.012, uLoop * 1.06);
    float headD = uLoop * 1.06 - fs.w;
    float head = uLoop > 0.0 && uLoop < 1.0 ? exp(-headD * headD * 420.0) : 0.0;
    vec3 tcol = mix(mix(base * 0.80, uThread, 0.16), uThread, lit);
    tcol = mix(tcol, MUSTARD * 1.5, head * 0.9);
    float prof = sqrt(max(0.0, 1.0 - min(fs.y * fs.y, 0.95)));
    tcol *= 0.80 + 0.28 * prof;
    tcol *= 1.0 + 0.13 * sin(fs.z * 40.0 + fs.y * 1.9) * (1.0 - smoothstep(0.02, 0.05, px)); // twist of the thread
    // soft contact shadow
    vec4 f2 = frameStitch(p + uLight * 0.05, 0.05);
    col *= 1.0 - 0.26 * f2.x;
    col = mix(col, tcol, fs.x);
  }

  // --- outlines, number, corner motifs
  {
    vec2 luv = p / CELL + 0.5;
    vec4 l = texture2D(uLin, luv);
    vec2 lt = vec2(0.030) / CELL;
    float ax = texture2D(uLin, luv + vec2(lt.x, 0)).a - texture2D(uLin, luv - vec2(lt.x, 0)).a;
    float ay = texture2D(uLin, luv + vec2(0, lt.y)).a - texture2D(uLin, luv - vec2(0, lt.y)).a;
    float ls = texture2D(uLin, luv + uLight * 0.045 / CELL).a;
    vec3 lc = toLin(l.rgb / max(l.a, 0.02));
    bool inPic = all(lessThan(abs(p), GRID * ST * 0.5 + 0.1));
    float k = inPic ? smoothstep(0.0, 0.5, dyeAt(ip)) : smoothstep(0.82, 0.95, uLoop);
    vec3 raw = uRawLine * mix(0.94, 1.06, flatK) * (0.86 + 0.28 * smoothstep(0.0, 0.5, abs(dot(lc, vec3(0.333)) - 0.25)));
    vec3 lcol = mix(raw, lc, k);
    col *= 1.0 - 0.22 * ls * (1.0 - l.a);
    col = mix(col, lcol, l.a);
    g += vec2(ax, ay) * 0.35 * l.a;
  }

  // contact shade under the sole and the flanks of the iron
  col *= 1.0 - 0.42 * uWave.w * exp(-max(sd, 0.0) * 5.0) - 0.10 * uWave.w * exp(-max(sd, 0.0) * 1.4);

  // --- nudge toward what is left
  float todo = smoothstep(${f(DONE_R)}, ${f(DONE_R + 0.12)}, r) * uFlash;
  if (todo > 0.01) {
    // the spot blinks as a field of little golden stitches, twinkling a bit out of step
    float tw = 0.75 + 0.25 * sin(hash12(ip) * 40.0 + uFlash * 5.0);
    float m = armCover(gp - ip - 0.5, 0.21);
    m = mix(m, 0.62, smoothstep(0.35, 0.9, gpx));
    col = mix(col, MUSTARD * 1.35, todo * tw * (0.16 + 0.80 * m));
  }

  o.col = col;
  o.grad = g;
  return o;
}
`;

/** One material per cell (same compiled program), so a cell can be thrown away with its textures. */
export function createClothMaterial(uniforms, quality) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: quality !== 'low' });
  const q = { low: 0, mid: 1, high: 2 }[quality] ?? 2;
  mat.defines = { ...mat.defines, QUALITY: q };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vCell;\nvarying vec3 vPath;\n${GLSL_NOISE}\n${GLSL_CLOTH}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `
        vec2 cp = position.xz;
        vCell = cp;
        vec3 sp = stripPath(cp.x + uCellX);
        vPath = sp;
        float ch = clothHeight(cp) + 0.02;
        vec3 transformed = vec3(sp.x - sin(sp.z) * ch, sp.y + cos(sp.z) * ch, cp.y);
        // the sole drags the cloth along a little; it springs back when the iron stops
        float near = exp(-max(soleDist(vec2(sp.x, cp.y)).x, 0.0) * 0.8) * (1.0 - rollAmt(sp.x));
        transformed.xz += uDrag * near * smoothstep(0.0, 1.2, CELL.x * 0.5 - abs(cp.x));
      `);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_CLOTH}\n${FRAG}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nCloth cl = clothSurface(vCell);\ndiffuseColor = vec4(cl.col, cl.alpha);\nif (cl.alpha < 0.02) discard;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          // the slope up to the roller is shaded gentler than it is, or it reads as a dark stripe
          float sl = vPath.z * (vPath.z > 0.0 ? 0.8 : 0.42);
          vec3 T = vec3(cos(sl), sin(sl), 0.0);
          vec3 U = vec3(-T.y, T.x, 0.0);
          vec3 wn = normalize(U - T * cl.grad.x - vec3(0.0, 0.0, 1.0) * cl.grad.y);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }
      `)
      .replace('#include <aomap_fragment>', /* glsl */ `
        reflectedLight.indirectDiffuse *= cl.ao;
        reflectedLight.directDiffuse *= cl.shade * mix(1.0, cl.ao, 0.35);
      `);
  };
  mat.customProgramCacheKey = () => `iron-cloth-${q}`;
  return mat;
}

export { CELL_W, CELL_D };

import * as THREE from 'three';
import { P } from '../palette.js';

// All lighting in this toy is analytic. There are no three.js lights: only the headlight cones of
// up to two robots, and (rarely) the beam of a car passing outside the window.
//
// Shadows of the headlights come from a one-dimensional map: for RAYS directions inside the cone
// the CPU stores how far the light gets before it hits a piece of furniture.

export const RAYS = 160;
export const CONE = 1.15; // half angle covered by the map, radians
const FAR = 26;

const ROWS = 3; // player, the other robot, the car outside
const visData = new Uint16Array(RAYS * ROWS * 4);
const visTex = new THREE.DataTexture(visData, RAYS, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
visTex.magFilter = THREE.LinearFilter;
visTex.minFilter = THREE.LinearFilter;

/** Uniforms shared by reference between every material. */
export const shared = {
  uTime: { value: 0 },
  uLampPos: { value: [new THREE.Vector3(), new THREE.Vector3(0, -50, 0)] },
  uLampDir: { value: [new THREE.Vector2(0, -1), new THREE.Vector2(0, 1)] }, // heading on the floor plane
  uLampCol: { value: [new THREE.Color(P.lamp), new THREE.Color(0, 0, 0)] },
  uVis: { value: visTex },
  uSweepPos: { value: new THREE.Vector3(0, 0, 0) }, // car light behind the window
  uSweepDir: { value: new THREE.Vector3(1, 0, 0) },
  uSweep: { value: 0 }, // 0 = off
  uRes: { value: new THREE.Vector2(1, 1) },
  // ripples of brightness running out over the neon: x, z, age in seconds, strength
  uKnock: { value: [new THREE.Vector4(0, 0, 9, 0), new THREE.Vector4(0, 0, 9, 0)] },
};

/** Start a ripple: slot 0 for bumps, 1 for the door. */
export function knock(i, x, z, strength) { shared.uKnock.value[i].set(x, z, 0, strength); }

/**
 * Refresh one row of the visibility map.
 * @param {number} row    0 player, 1 the other robot, 2 the car outside the window
 * @param {(x,z,dx,dz,max)=>number} cast  distance to the first light blocker
 */
export function updateVisibility(row, x, z, heading, cast, far = FAR) {
  for (let i = 0; i < RAYS; i++) {
    const a = heading + ((i + 0.5) / RAYS * 2 - 1) * CONE;
    const d = cast(x, z, Math.sin(a), Math.cos(a), far);
    visData[(row * RAYS + i) * 4] = THREE.DataUtils.toHalfFloat(d);
  }
  visTex.needsUpdate = true;
}

/** Read back a ray (used by the "seen" mask so it agrees with what is drawn). */
export function visibilityAt(row, rel) {
  const i = Math.max(0, Math.min(RAYS - 1, Math.floor((rel / CONE * 0.5 + 0.5) * RAYS)));
  return THREE.DataUtils.fromHalfFloat(visData[(row * RAYS + i) * 4]);
}

export const GLSL_LIGHT = /* glsl */ `
uniform float uTime;
uniform vec3 uLampPos[2];
uniform vec2 uLampDir[2];
uniform vec3 uLampCol[2];
uniform sampler2D uVis;
uniform vec3 uSweepPos, uSweepDir;
uniform float uSweep;

// how much of headlight i reaches world point p (n = surface normal, up for the floor)
float lampAt(int i, vec3 p, vec3 n, float bias) {
  vec3 lp = i == 0 ? uLampPos[0] : uLampPos[1];
  vec2 ld = i == 0 ? uLampDir[0] : uLampDir[1];
  vec2 d = p.xz - lp.xz;
  float dist = length(d) + 1e-4;
  vec2 dn = d / dist;
  float c = dot(dn, ld);
  if (c < 0.2 || dist > 26.0) return 0.0;
  float rel = atan(ld.y * dn.x - ld.x * dn.y, c); // signed angle from the heading
  float u = rel / ${CONE.toFixed(3)} * 0.5 + 0.5;
  float row = (float(i) + 0.5) / 3.0;
  float vis = 0.0;
  float spread = 0.012;
  for (int k = -1; k <= 1; k++) {
    float h = texture2D(uVis, vec2(u + float(k) * spread, row)).r + bias;
    vis += 1.0 - smoothstep(h, h + 0.35, dist);
  }
  vis /= 3.0;
  float cone = smoothstep(0.72, 0.99, c);
  cone = cone * cone;
  float att = exp(-dist / 6.5) * 1.25 * smoothstep(0.0, 0.9, dist);
  float up = (p.y - lp.y) / (dist + 0.6); // the beam is aimed low
  float vert = 1.0 - smoothstep(0.05, 0.62, up);
  vec3 l = normalize(vec3(-d.x, lp.y - p.y + 0.35, -d.y));
  float ndl = max(dot(n, l), 0.0) * 0.8 + 0.2;
  return vis * cone * att * vert * ndl;
}

vec3 lamps(vec3 p, vec3 n, float bias) {
  vec3 c = uLampCol[0] * lampAt(0, p, n, bias);
  if (uLampCol[1].r > 0.0) c += uLampCol[1] * lampAt(1, p, n, bias); // seldom there
  return c;
}

// the car outside: a window-shaped slab of light with a cross bar, sliding through the room
float sweepAt(vec3 p, vec3 n) {
  if (uSweep <= 0.0) return 0.0;
  vec3 d = p - uSweepPos;
  float along = dot(d, uSweepDir);
  if (along < 0.0) return 0.0;
  vec3 side = normalize(cross(uSweepDir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, uSweepDir);
  vec2 q = vec2(dot(d, side), dot(d, up)) / (4.0 + along * 0.32);
  float w = smoothstep(1.06, 0.92, abs(q.x)) * smoothstep(1.35, 1.15, abs(q.y));
  w *= smoothstep(0.03, 0.06, abs(q.x)) * smoothstep(0.03, 0.06, abs(q.y - 0.25));
  // furniture throws long soft shadows that run out after a few steps
  vec2 q2 = p.xz - uSweepPos.xz;
  float dist = length(q2), sh = 0.0;
  vec2 dn = q2 / dist, hd = normalize(uSweepDir.xz);
  float u = atan(hd.y * dn.x - hd.x * dn.y, dot(dn, hd)) / ${CONE.toFixed(3)} * 0.5 + 0.5;
  for (int k = -1; k <= 1; k++) { float h = texture2D(uVis, vec2(u + float(k) * 0.007, 5.0 / 6.0)).r + p.y * 1.4; sh += smoothstep(h, h + 0.5, dist) * exp(-max(dist - h, 0.0) / 7.0); }
  w *= 1.0 - 0.3 * sh * 0.92 * (1.0 - smoothstep(2.0, 4.0, p.y));
  return uSweep * w * (0.25 + 0.75 * max(dot(n, -uSweepDir), 0.0)) * exp(-along / 60.0);
}
`;

// Which parts of a room the headlight has touched so far.
export const GLSL_SEEN = /* glsl */ `
uniform sampler2D uSeen;
uniform vec4 uSeenRect; // x0, z0, 1/width, 1/depth
float seenAt(vec2 p) { return texture2D(uSeen, (p - uSeenRect.xy) * uSeenRect.zw).r; }
`;

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
/** Seen-uniforms for things that are always visible (the robot, the cat). */
export const ALWAYS_SEEN = { uSeen: { value: white }, uSeenRect: { value: new THREE.Vector4(0, 0, 1, 1) } };

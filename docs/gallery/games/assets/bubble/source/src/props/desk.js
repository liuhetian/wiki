import * as THREE from 'three';
import { patch, GLSL_NOISE } from '../glsl.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { canvasTexture } from '../textures.js';
import { roundRect, slab } from '../geo.js';

const MW = 64, MD = 50; // cutting mat, cm

/** Wear that never changes, drawn once: r cloudy tone, g old knife marks, b patchy print, a sheen. */
function bakeWear(renderer) {
  const rt = new THREE.WebGLRenderTarget(2048, 1600, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      ${GLSL_NOISE}
      float cutLine(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t) / (0.35 + 0.65 * sin(3.1416 * clamp(t, 0.02, 0.98))); }
      void main() {
        vec2 mp = vec2(vUv.x - 0.5, 0.5 - vUv.y) * vec2(${MW.toFixed(1)}, ${MD.toFixed(1)});
        float cuts = 9.0;
        for (int i = 0; i < 26; i++) {
          float fi = float(i); vec2 a = (vec2(hash12(vec2(fi, 1.0)), hash12(vec2(fi, 2.0))) - 0.5) * vec2(58.0, 44.0); float an = hash12(vec2(fi, 3.0)) * 6.28;
          if (hash12(vec2(fi, 5.0)) < 0.6) an = floor(an / 1.5708) * 1.5708 + 0.04 * (hash12(vec2(fi, 6.0)) - 0.5);
          cuts = min(cuts, cutLine(mp, a, a + vec2(cos(an), sin(an)) * (3.0 + 13.0 * hash12(vec2(fi, 4.0)))));
        }
        gl_FragColor = vec4(0.25 + 0.5 * fbm(mp * 0.22 + 3.0), 1.0 - smoothstep(0.012, 0.045, cuts), fbm(mp * 1.3), fbm(mp * 0.6));
      }`,
    depthTest: false, depthWrite: false, toneMapped: false }));
  renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(null);
  quad.material.dispose(); quad.dispose();
  return rt.texture;
}

/** Green self-healing cutting mat with printed grid on an oak desk. The mat's top is y = 0. */
export function createDesk(renderer) {
  const g = new THREE.Group();
  // printed numbers and the angle guides; the grid itself is drawn in the shader so it stays crisp
  const print = canvasTexture(2048, 1600, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const sx = w / MW, sy = h / MD, m = 2.5;
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.fillStyle = 'rgba(255,255,255,.95)';
    c.font = `600 ${Math.round(sx * 0.85)}px "DejaVu Sans","Helvetica Neue",Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i <= 58; i += 2) { const x = (m + 0.5 + i) * sx; c.fillText(String(i), x, h - 1.25 * sy); c.save(); c.translate(x, 1.25 * sy); c.rotate(Math.PI); c.fillText(String(i), 0, 0); c.restore(); }
    for (let i = 2; i <= 44; i += 2) { const y = h - (m + 0.5 + i) * sy; c.save(); c.translate(1.25 * sx, y); c.rotate(Math.PI / 2); c.fillText(String(i), 0, 0); c.restore(); c.save(); c.translate(w - 1.25 * sx, y); c.rotate(-Math.PI / 2); c.fillText(String(i), 0, 0); c.restore(); }
    c.lineWidth = 2.6; c.globalAlpha = 0.75;
    const ox = (m + 0.5) * sx, oy = h - (m + 0.5) * sy;
    for (const a of [30, 45, 60]) { const r = a * Math.PI / 180, L = Math.min((MW - 2 * m - 1) / Math.cos(r), (MD - 2 * m - 1) / Math.sin(r)); c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(r) * L * sx, oy - Math.sin(r) * L * sy); c.stroke(); }
    for (const r of [4, 8, 12]) { c.beginPath(); c.ellipse(ox + 46 * sx, oy - 34 * sy, r * sx, r * sy, 0, 0, 7); c.stroke(); }
  }, { srgb: false, aniso: 16 });
  const mat = patch(new THREE.MeshPhysicalMaterial({ color: '#25594c', roughness: 0.62, specularIntensity: 0.7 }), {
    key: 'mat', uniforms: { tPrint: { value: print }, tWear: { value: bakeWear(renderer) } },
    fragmentDecl: /* glsl */ `
      uniform sampler2D tPrint, tWear;
      float rule(vec2 p, float step_, float w) {
        vec2 q = p / step_, f = abs(fract(q - 0.5) - 0.5) * step_, aa = fwidth(p) * 0.75 + 1e-4;
        vec2 l = (1.0 - smoothstep(vec2(w) - aa, vec2(w) + aa, f)) * min(vec2(1.0), w * 2.0 / aa);
        return max(l.x, l.y);
      }`,
    color: /* glsl */ `
      vec2 mp = vOPos.xz; vec2 hs = vec2(${(MW / 2 - 2.5).toFixed(2)}, ${(MD / 2 - 2.5).toFixed(2)});
      float isTop = step(0.5, vONor.y);
      vec2 gp = mp - vec2(-hs.x + 0.5, hs.y - 0.5);
      vec2 inb = step(abs(mp), hs - 0.48);
      float ins = inb.x * inb.y;
      float ln = rule(gp, 1.0, 0.016) * 0.34;
      ln = max(ln, rule(gp, 5.0, 0.034) * 0.75) * ins;
      float aab = fwidth(mp.x) + 1e-4;
      float border = (1.0 - smoothstep(0.05 - aab, 0.05 + aab, min(abs(abs(mp.x) - hs.x + 0.5) + 99.0 * step(hs.y - 0.5, abs(mp.y)), abs(abs(mp.y) - hs.y + 0.5) + 99.0 * step(hs.x - 0.5, abs(mp.x)))));
      ln = max(ln, border * 0.8);
      // half-centimetre ticks outside the frame
      ln = max(ln, texture2D(tPrint, vec2(mp.x / ${MW.toFixed(1)} + 0.5, 0.5 - mp.y / ${MD.toFixed(1)})).a * 0.72);
      vec4 wear = texture2D(tWear, vec2(mp.x / ${MW.toFixed(1)} + 0.5, 0.5 - mp.y / ${MD.toFixed(1)}));
      vec3 base = diffuseColor.rgb * (0.80 + 0.40 * wear.r) * (0.965 + 0.07 * hash12(floor(mp * 46.0)));
      float cut = wear.g * isTop;
      ln *= isTop * (0.80 + 0.35 * wear.b);
      base = mix(base, base * 1.45 + 0.015, cut * 0.5);
      diffuseColor.rgb = mix(base, vec3(0.62, 0.74, 0.60), ln);`,
    rough: 'roughnessFactor += 0.10 * (wear.a - 0.5) - 0.10 * ln;',
    normal: 'normal = bumpN(normal, 0.0045 * vnoise(vOPos.xz * 15.0) * fine(vOPos.xz * 15.0) + 0.0025 * vnoise(vOPos.xz * 31.0) * fine(vOPos.xz * 31.0));',
  });
  const m = new THREE.Mesh(slab(roundRect(MW, MD, 1.4), -0.32, 0, 0.06), mat);
  m.receiveShadow = true; m.castShadow = true;
  g.add(m);

  const oak = patch(new THREE.MeshPhysicalMaterial({ color: '#a97e54', roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.4 }), {
    key: 'oak',
    fragmentDecl: /* glsl */ `
      vec3 oakAt(vec2 p, out float rg) {
        float plank = floor(p.y / 11.0); float o = hash12(vec2(plank, 4.0)) * 80.0;
        vec2 q = vec2(p.x * 0.045 + o, p.y * 0.55 + o);
        float warp = fbm(vec2(p.x * 0.03 + o, p.y * 0.12)) * 5.0;
        float rings = fbm(vec2(q.x * 1.2, q.y + warp));
        float pores = smoothstep(0.62, 0.80, vnoise(vec2(p.x * 0.75 + o, p.y * 12.0)));
        float fine = fbm(vec2(p.x * 0.35 + o, p.y * 7.0));
        vec3 c = mix(vec3(0.30, 0.175, 0.085), vec3(0.56, 0.37, 0.205), smoothstep(0.22, 0.75, rings * 0.65 + fine * 0.42));
        c *= 0.86 + 0.26 * hash12(vec2(plank, 9.0));
        c *= 1.0 - 0.34 * pores;
        float gap = smoothstep(0.05, 0.0, abs(fract(p.y / 11.0 + 0.5) - 0.5) * 11.0);
        rg = pores * 0.2 + gap * 0.3;
        return c * (1.0 - 0.75 * gap);
      }`,
    color: 'float orr; diffuseColor.rgb = oakAt(vWPos.xz, orr);',
    rough: 'roughnessFactor += orr;',
  });
  const d = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), oak);
  d.rotation.x = -Math.PI / 2; d.position.y = -0.33; d.receiveShadow = true;
  g.add(d);
  return g;
}

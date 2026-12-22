import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _uv = { x: 0, y: 0 };

/**
 * Collects geometry for the washable surface material. Every vertex gets
 *   aDirt  where its dirt lives in the atlas (projected on a chart)
 *   aTile  position in tile units
 *   aKind  (surface kind, region)
 */
export class SurfGeo {
  constructor(field) { this.field = field; this.parts = []; this.jobs = []; }

  /**
   * chart: a chart, or (position, normal) → chart.  tile: (position, normal) → [u, v].
   * Uvs are resolved in build(), after the field has been sealed.
   */
  add(geo, { chart, kind, region, tile, matrix }) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    this.jobs.push({ g, chart, kind, region, tile });
    return this;
  }

  /** Rectangle from a corner along u and v (world units), split into nu x nv. */
  quad(o, u, v, w, h, opt, nu = 1, nv = 1) {
    const U = new THREE.Vector3(...u), V = new THREE.Vector3(...v), O = new THREE.Vector3(...o);
    const N = opt.n ? new THREE.Vector3(...opt.n) : new THREE.Vector3().crossVectors(U, V);
    const flip = new THREE.Vector3().crossVectors(U, V).dot(N) < 0;
    const pos = [], nor = [];
    const at = (i, j) => _v.copy(O).addScaledVector(U, (w * i) / nu).addScaledVector(V, (h * j) / nv).toArray();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      pos.push(...(flip ? [...a, ...c, ...b, ...a, ...d, ...c] : [...a, ...b, ...c, ...a, ...c, ...d]));
      for (let k = 0; k < 6; k++) nor.push(N.x, N.y, N.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return this.add(g, opt);
  }

  build() {
    const parts = this.jobs.map(({ g, chart, kind, region, tile }) => {
      const p = g.attributes.position, nr = g.attributes.normal, n = p.count;
      const dirt = new Float32Array(n * 2), tl = new Float32Array(n * 2), kd = new Float32Array(n * 2);
      const mid = new THREE.Vector3(), mn = new THREE.Vector3();
      for (let i = 0; i < n; i += 3) {
        // one chart per triangle, chosen at its centre
        mid.set(0, 0, 0); mn.set(0, 0, 0);
        for (let k = 0; k < 3; k++) { mid.add(_v.fromBufferAttribute(p, i + k)); mn.add(_n.fromBufferAttribute(nr, i + k)); }
        mid.divideScalar(3); mn.normalize();
        const c = typeof chart === 'function' ? chart(mid, mn) : chart;
        for (let k = i; k < i + 3; k++) {
          _v.fromBufferAttribute(p, k); _n.fromBufferAttribute(nr, k);
          this.field.uv(c, _v.x, _v.y, _v.z, _uv);
          dirt[k * 2] = _uv.x; dirt[k * 2 + 1] = _uv.y;
          const t = tile ? tile(_v, mn) : autoTile(_v, mn);
          tl[k * 2] = t[0]; tl[k * 2 + 1] = t[1];
          kd[k * 2] = kind; kd[k * 2 + 1] = region;
        }
      }
      g.setAttribute('aDirt', new THREE.BufferAttribute(dirt, 2));
      g.setAttribute('aTile', new THREE.BufferAttribute(tl, 2));
      g.setAttribute('aKind', new THREE.BufferAttribute(kd, 2));
      return g;
    });
    const out = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    this.jobs.length = 0;
    out.computeBoundingSphere();
    return out;
  }
}

/** Box-projected coordinates for surfaces without a tile layout. */
export function autoTile(p, n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return [p.x / 1.3, p.z / 1.3];
  return ax > az ? [p.z / 1.3, p.y / 1.3] : [p.x / 1.3, p.y / 1.3];
}

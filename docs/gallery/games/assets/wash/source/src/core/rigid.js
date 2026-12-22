import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Many separately moving rigid parts as one draw call. Every part follows its own bone with full weight, so a bone
 * is used exactly like the Mesh it replaces: position, rotation and scale it, nest it, tween it.
 *
 *   const bone = new THREE.Bone(); parent.add(bone);
 *   const mesh = rigid([[bone, geometry], ...], material); anywhere.add(mesh);
 *
 * Hide a single part by scaling its bone to (almost) nothing.
 */
export function rigid(parts, material) {
  const bones = [];
  const geos = parts.map(([bone, g]) => {
    let k = bones.indexOf(bone); if (k < 0) k = bones.push(bone) - 1;
    const n = g.attributes.position.count, idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { idx[i * 4] = k; w[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    return g;
  });
  const geo = mergeGeometries(geos, false); geos.forEach((g) => g.dispose());
  return attach(geo, bones, material);
}

/** The same parts again on another set of bones (same order). */
export const again = (mesh, bones) => attach(mesh.geometry, bones, mesh.material);

function attach(geo, bones, material) {
  const m = new THREE.SkinnedMesh(geo, material);
  m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());   // parts are modelled around their own bone
  m.frustumCulled = false;
  return m;
}

/**
 * Collapse everything that never moves and shares the plain material into a few meshes. Roughness and metalness move
 * from the material into a vertex attribute, so different finishes can live in one mesh.
 * roots: groups to search; userData.keep on a mesh leaves it alone.
 */
export function mergeStatics(scene, roots, makeMaterial) {
  const sets = new Map();
  for (const root of roots) root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.keep || o.material.userData.plain !== 'static') return;
    const key = `${+o.castShadow}${+!!o.userData.noAO}`;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(o);
  });
  for (const [key, list] of sets) {
    const geos = list.map((o) => {
      o.updateWorldMatrix(true, false);
      const g = o.geometry.applyMatrix4(o.matrixWorld), n = g.attributes.position.count, rm = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { rm[i * 2] = o.material.roughness; rm[i * 2 + 1] = o.material.metalness; }
      g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
      o.removeFromParent();
      return g;
    });
    const m = new THREE.Mesh(mergeGeometries(geos, false), makeMaterial());
    geos.forEach((g) => g.dispose());
    m.castShadow = key[0] === '1'; m.receiveShadow = true; m.userData.noAO = key[1] === '1';
    scene.add(m);
  }
}

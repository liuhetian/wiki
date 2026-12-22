import * as THREE from 'three';

export const NO_REFLECT = 1; // layer for things that must not show up in mirrors (floor, trail, cones)

const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3();
const _r = new THREE.Matrix4(), _plane = new THREE.Plane(), _c = new THREE.Vector4(), _q = new THREE.Vector4();

/**
 * Mirror image of the scene in a plane, at reduced size, with an extra blurred copy. Used for the
 * glossy floor (plane y = 0) and for the mirror in the hallway.
 */
export class PlanarReflector {
  constructor(scene, camera, { scale = 0.5, blur = true, clip = false } = {}) {
    Object.assign(this, { scene, camera, scale, blur, clip });
    const o = { type: THREE.HalfFloatType };
    this.rt = new THREE.WebGLRenderTarget(4, 4, o);
    this.soft = blur ? [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false })) : [];
    this.softUp = blur ? new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }) : null;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.set(0);
    this.point = new THREE.Vector3(0, 0, 0);
    this.normal = new THREE.Vector3(0, 1, 0);
    this.enabled = true;
    this.skip = null; // () => objects to leave out
    this.quad = null; // corners of the mirror in the world, when it is only a small part of the picture
    this.uniforms = {
      uRefl: { value: this.rt.texture },
      uReflMid: { value: (this.soft[0] ?? this.rt).texture },
      uReflSoft: { value: (this.softUp ?? this.rt).texture },
      uReflMat: { value: new THREE.Matrix4() },
      uReflOn: { value: 1 },
    };
  }

  setSize(w, h) {
    w = Math.max(4, Math.round(w * this.scale)); h = Math.max(4, Math.round(h * this.scale));
    this.rt.setSize(w, h);
    this.soft.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.softUp?.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
  }

  render(post) {
    this.uniforms.uReflOn.value = this.enabled ? 1 : 0;
    if (!this.enabled) return;
    const { camera, cam, point } = this;
    const n = _n.copy(this.normal);
    // mirror the eye, the look-at point and the up vector
    _p.setFromMatrixPosition(camera.matrixWorld);
    _v.subVectors(point, _p);
    if (_v.dot(n) > 0) return; // looking at the back of the mirror
    _v.reflect(n).negate().add(point);
    _r.extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(_r).add(_p);
    _t.subVectors(point, look).reflect(n).negate().add(point);
    cam.position.copy(_v);
    cam.up.set(0, 1, 0).applyMatrix4(_r).reflect(n);
    cam.lookAt(_t);
    cam.near = camera.near; cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.uniforms.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    if (this.clip) { // cut away what is behind the glass: tilt the near plane onto it (Lengyel)
      _plane.setFromNormalAndCoplanarPoint(n, point).applyMatrix4(cam.matrixWorldInverse);
      const e = cam.projectionMatrix.elements, c = _c.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
      _q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      c.multiplyScalar(2 / c.dot(_q));
      e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    }
    const r = post.renderer, { rt } = this;
    if (this.quad) { // only the part of the image that the mirror on the wall can show
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
      for (const q of this.quad) {
        _c.set(q.x, q.y, q.z, 1).applyMatrix4(this.uniforms.uReflMat.value);
        if (_c.w <= 0) { x0 = y0 = 0; x1 = y1 = 1; break; }
        x0 = Math.min(x0, _c.x / _c.w); x1 = Math.max(x1, _c.x / _c.w); y0 = Math.min(y0, _c.y / _c.w); y1 = Math.max(y1, _c.y / _c.w);
      }
      x0 = Math.max(0, Math.floor(x0 * rt.width) - 2); x1 = Math.min(rt.width, Math.ceil(x1 * rt.width) + 2);
      y0 = Math.max(0, Math.floor(y0 * rt.height) - 2); y1 = Math.min(rt.height, Math.ceil(y1 * rt.height) + 2);
      if (x1 <= x0 || y1 <= y0) return; // out of sight
      rt.scissorTest = true;
      rt.scissor.set(x0, y0, x1 - x0, y1 - y0);
    }
    const hidden = (this.skip?.() ?? []).filter((o) => o?.visible);
    for (const o of hidden) o.visible = false;
    r.setRenderTarget(rt);
    r.render(this.scene, cam);
    for (const o of hidden) o.visible = true;
    if (this.blur) {
      post.downsample(this.rt, this.soft[0], false);
      post.downsample(this.soft[0], this.soft[1], false);
      post.downsample(this.soft[1], this.soft[2], false);
      post.upsample(this.soft[2], this.soft[1], this.softUp, 0.5);
    }
  }
}

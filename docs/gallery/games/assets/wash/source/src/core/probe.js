import * as THREE from 'three';
import { shared } from '../mat/surface.js';

const FACES = [0, 1, 2, 4, 5];   // +x -x +y +z -z; the floor never looks down, so -y is skipped

/**
 * What the wet floor mirrors: one cube map of the yard, taken from its middle and looked up with box projection so
 * walls, flowers and the blue door sit where they should. Refreshed only when an area has changed, one face per frame.
 */
export class Probe {
  constructor(stage, size) {
    this.stage = stage;
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(0.5, 700, this.rt);
    this.cam.position.copy(shared.uProbeAt.value);
    this.cam.coordinateSystem = stage.renderer.coordinateSystem; this.cam.updateCoordinateSystem();
    this.cam.updateMatrixWorld(true);
    shared.uProbe.value = this.rt.texture;
    this.todo = 0; this.refresh();
  }

  refresh() { this.todo = FACES.length; }

  /** hide: objects that must not show up in it (the floor itself, the gun, flying water). all: every face now. */
  update(hide, all = false) {
    if (!this.todo) return;
    const { renderer, scene } = this.stage, was = hide.map((o) => o.visible), back = renderer.getRenderTarget();
    hide.forEach((o) => { o.visible = false; });
    do {
      const f = FACES[FACES.length - this.todo--];
      this.rt.texture.generateMipmaps = this.todo === 0;
      renderer.setRenderTarget(this.rt, f);
      renderer.render(scene, this.cam.children[f]);
    } while (all && this.todo);
    renderer.setRenderTarget(back);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
}

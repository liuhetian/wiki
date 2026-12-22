import * as THREE from 'three';

// sRGB hex, straight from the brief.
export const P = {
  bg: 0x0d0f1a, body: 0x161a2c, shell: 0x2a2f45, lamp: 0xfff1cf, eye: 0xffe14a,
  cyan: 0x3df0ff, magenta: 0xff4fd8, green: 0xb6ff3c, amber: 0xffb23c, violet: 0x9b6bff, white: 0xfff6e0,
  red: 0xff3b30, fish: 0xff8a2a,
};

/** Bean colours by index: the five neons plus warm white. */
export const BEANS = [P.cyan, P.magenta, P.green, P.amber, P.violet, P.white];
export const CYAN = 0, MAGENTA = 1, GREEN = 2, AMBER = 3, VIOLET = 4, WHITE = 5;

/** The same six as linear RGB triples, ready for buffers and uniforms. */
export const BEAN_RGB = BEANS.map((h) => new THREE.Color(h).toArray());

export const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
export const rgb = (hex) => new THREE.Color(hex).toArray();

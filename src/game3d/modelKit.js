import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SURFACES } from './materials.js';
import { SIGN_COUNT, signUv } from './textures.js';

// Models are built from primitives and merged per material: the vertex-coloured "surface" part is one
// draw call, foliage cards and shop signs (textured) add at most one more. Colours are sun-faded,
// real-world tones rather than flat toy colours; roughness/metalness live in the `surface` attribute.
const C = {
  taxi: 0xe2ad1e,
  taxiDark: 0xb48612,
  red: 0xa8261f,
  brick: 0x9c2f22,
  tail: 0xd2160c,
  amber: 0xff8a1a,
  green: 0x2f6e45,
  greenDark: 0x23573a,
  blue: 0x2c5a8a,
  blueDark: 0x22476d,
  cream: 0xeadcc0,
  white: 0xe8e6df,
  offWhite: 0xd9d4c6,
  glass: 0x141b22,
  tyre: 0x161514,
  plastic: 0x262523,
  rim: 0x8d8e8c,
  chrome: 0xcfd2d4,
  grey: 0x8b8c88,
  skin: 0x5b3920,
  wood: 0x7a4e2c,
  woodLight: 0x9a6a3e,
  orange: 0xe5781c,
  navy: 0x27324a,
  laterite: 0xa65232,
  ochre: 0xdcb76a,
  tin: 0x8e8a80,
  rust: 0x8a5a3c,
  trunk: 0x6a5a48,
  sand: 0xc89c68,
  yellowCan: 0xe9c21a,
};

const tmpColor = new THREE.Color();
const tmpMatrix = new THREE.Matrix4();
const tmpQuaternion = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPosition = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

function transformMatrix({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  return tmpMatrix.compose(
    tmpPosition.set(x, y, z),
    tmpQuaternion.setFromEuler(tmpEuler.set(rx, ry, rz)),
    tmpScale.set(sx, sy, sz),
  );
}

class Kit {
  constructor() {
    this.parts = [];
    this.textured = new Map();
  }

  add(geometry, color, transform = {}) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    part.deleteAttribute('uv');
    part.applyMatrix4(transformMatrix(transform));
    const count = part.attributes.position.count;
    tmpColor.set(color);
    const surface = SURFACES[transform.s ?? 'matte'];
    const colors = new Float32Array(count * 3);
    const surfaces = new Float32Array(count * 4);
    for (let index = 0; index < count; index += 1) {
      colors.set([tmpColor.r, tmpColor.g, tmpColor.b], index * 3);
      surfaces.set(surface, index * 4);
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.setAttribute('surface', new THREE.BufferAttribute(surfaces, 4));
    this.parts.push(part);
    return this;
  }

  // Textured parts (foliage, signs) keep their UVs and go into a separate merged geometry.
  addTextured(material, geometry, transform = {}) {
    const { fixedNormal } = geometry.userData;
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    part.applyMatrix4(transformMatrix(transform));
    if (fixedNormal) {
      const normals = part.attributes.normal;
      for (let index = 0; index < normals.count; index += 1) normals.setXYZ(index, fixedNormal.x, fixedNormal.y, fixedNormal.z);
    }
    if (!this.textured.has(material)) this.textured.set(material, []);
    this.textured.get(material).push(part);
    return this;
  }

  box(width, height, depth, color, transform) {
    return this.add(new THREE.BoxGeometry(width, height, depth), color, transform);
  }

  // Bevelled box: the rounded edges catch the light and the sky reflection like real bodywork.
  rbox(width, height, depth, radius, color, transform) {
    const safeRadius = Math.min(radius, width / 2 - 0.001, height / 2 - 0.001, depth / 2 - 0.001);
    return this.add(new RoundedBoxGeometry(width, height, depth, 2, safeRadius), color, transform);
  }

  // Box whose top face is narrower/shorter: windscreens, cabins, roofs.
  taper(width, height, depth, { topWidth = width, topDepth = depth, topShiftZ = 0 }, color, transform) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      if (position.getY(index) > 0) {
        position.setX(index, position.getX(index) * (topWidth / width));
        position.setZ(index, position.getZ(index) * (topDepth / depth) + topShiftZ);
      }
    }
    geometry.computeVertexNormals();
    return this.add(geometry, color, transform);
  }

  cylinder(radiusTop, radiusBottom, height, segments, color, transform) {
    return this.add(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), color, transform);
  }

  cone(radius, height, segments, color, transform) {
    return this.add(new THREE.ConeGeometry(radius, height, segments), color, transform);
  }

  ball(radius, color, transform, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(radius, detail), color, transform);
  }

  wheel(x, z, radius = 0.33, width = 0.24) {
    const side = Math.sign(x) || 1;
    this.cylinder(radius, radius, width, 18, C.tyre, { x, y: radius, z, rz: Math.PI / 2, s: 'rubber' });
    this.cylinder(radius * 0.62, radius * 0.62, 0.02, 14, C.rim, {
      x: x + side * (width / 2 + 0.005),
      y: radius,
      z,
      rz: Math.PI / 2,
      s: 'metal',
    });
    return this.cylinder(radius * 0.2, radius * 0.2, 0.04, 8, C.chrome, {
      x: x + side * (width / 2 + 0.02),
      y: radius,
      z,
      rz: Math.PI / 2,
      s: 'chrome',
    });
  }

  build() {
    const parts = [];
    if (this.parts.length) {
      const geometry = mergeGeometries(this.parts);
      this.parts.forEach((part) => part.dispose());
      geometry.computeBoundingSphere();
      parts.push({ material: 'surface', geometry });
    }
    this.textured.forEach((list, material) => {
      const geometry = mergeGeometries(list);
      list.forEach((part) => part.dispose());
      geometry.computeBoundingSphere();
      parts.push({ material, geometry });
    });
    return parts;
  }
}

// ---------- Shared pieces ----------

// Vehicles are seen from behind: their rear faces +z, towards the camera.
function car(kit, paint, { length = 3.6, cabinHeight = 0.5, cabinLength = 1.9 } = {}) {
  const rear = length / 2;
  [-0.78, 0.78].forEach((x) => [-length * 0.32, length * 0.32].forEach((z) => kit.wheel(x, z)));
  kit.rbox(1.72, 0.58, length, 0.16, paint, { y: 0.6, s: 'paint' });
  kit.rbox(1.76, 0.2, length + 0.05, 0.07, C.plastic, { y: 0.36, s: 'plastic' });
  const cabinY = 0.89 + cabinHeight / 2;
  kit.taper(1.52, cabinHeight, cabinLength, { topWidth: 1.3, topDepth: cabinLength * 0.6, topShiftZ: 0.06 }, C.glass, {
    y: cabinY,
    z: 0.1,
    s: 'glass',
  });
  kit.rbox(1.3, 0.07, cabinLength * 0.6, 0.03, paint, { y: 0.9 + cabinHeight, z: 0.16, s: 'paint' });
  // Rear pillars and the bodywork between the side windows.
  [-1, 1].forEach((side) => {
    kit.box(0.08, cabinHeight * 1.02, 0.1, paint, {
      x: side * 0.7,
      y: cabinY,
      z: 0.1 + cabinLength * 0.4,
      rz: side * 0.19,
      rx: 0.7,
      s: 'paint',
    });
    kit.rbox(0.12, 0.1, 0.2, 0.03, paint, { x: side * 0.88, y: 0.98, z: -0.45, s: 'paint' });
    kit.rbox(0.3, 0.15, 0.06, 0.025, C.tail, { x: side * 0.6, y: 0.74, z: rear + 0.005, s: 'light' });
    kit.box(0.08, 0.05, 0.05, C.amber, { x: side * 0.6, y: 0.64, z: rear + 0.01, s: 'lamp' });
  });
  kit.box(0.52, 0.13, 0.03, 0xefece2, { y: 0.52, z: rear + 0.03, s: 'plastic' });
  kit.box(0.42, 0.05, 0.035, 0x1d2a44, { y: 0.52, z: rear + 0.035 });
  kit.box(1.3, 0.012, 0.02, 0x161514, { y: 0.83, z: rear + 0.005 });
  kit.cylinder(0.035, 0.035, 0.14, 8, C.chrome, { x: 0.48, y: 0.27, z: rear + 0.02, rx: Math.PI / 2, s: 'chrome' });
  return kit;
}

function person(kit, { shirt, trousers, x = 0, y = 0, z = 0, seated = false, helmet = null }) {
  if (seated) {
    kit.rbox(0.18, 0.46, 0.2, 0.06, trousers, { x: x - 0.16, y: y + 0.12, z: z - 0.05, rx: 1.0, s: 'fabric' });
    kit.rbox(0.18, 0.46, 0.2, 0.06, trousers, { x: x + 0.16, y: y + 0.12, z: z - 0.05, rx: 1.0, s: 'fabric' });
  }
  kit.rbox(0.48, 0.56, 0.3, 0.1, shirt, { x, y: y + 0.55, z, s: 'fabric' });
  kit.ball(0.15, C.skin, { x, y: y + 1.0, z, s: 'skin' });
  if (helmet) kit.ball(0.18, helmet, { x, y: y + 1.04, z: z + 0.01, sy: 0.9, s: 'paint' }, 2);
  else kit.ball(0.155, 0x161210, { x, y: y + 1.05, z: z + 0.02, sy: 0.72, s: 'fabric' });
}

// ---------- Builders ----------

const builders = {
  taxi() {
    const kit = car(new Kit(), C.taxi);
    // Lomé taxis: yellow body, green roof sign.
    kit.rbox(0.56, 0.16, 0.26, 0.04, C.green, { y: 1.5, z: 0.16, s: 'paint' });
    kit.box(0.4, 0.07, 0.27, 0xf0ead6, { y: 1.5, z: 0.16, s: 'lamp' });
    kit.box(1.74, 0.06, 3.62, C.green, { y: 0.66, s: 'paint' });
    return kit.build();
  },

  sedan() {
    const kit = car(new Kit(), 0x9a9ea2, { length: 3.8, cabinHeight: 0.44, cabinLength: 1.8 });
    kit.box(1.2, 0.035, 0.04, C.chrome, { y: 0.86, z: 1.91, s: 'chrome' });
    return kit.build();
  },

  minibus() {
    const kit = new Kit();
    [-0.8, 0.8].forEach((x) => [-1.4, 1.4].forEach((z) => kit.wheel(x, z, 0.36)));
    kit.rbox(1.8, 1.56, 4.4, 0.2, C.white, { y: 1.1, s: 'paint' });
    kit.box(1.83, 0.5, 3.3, C.glass, { y: 1.5, z: -0.35, s: 'glass' });
    kit.rbox(1.46, 0.55, 0.05, 0.03, C.glass, { y: 1.47, z: 2.2, s: 'glass' });
    // Togo flag stripes along the body.
    [C.green, C.taxi, C.red].forEach((color, index) => {
      kit.box(1.83, 0.09, 4.3, color, { y: 0.95 - index * 0.1, s: 'paint' });
    });
    kit.rbox(1.84, 0.22, 4.44, 0.08, C.plastic, { y: 0.42, s: 'plastic' });
    // Roof rack and luggage.
    [-0.72, 0.72].forEach((x) => kit.box(0.05, 0.05, 3.4, C.grey, { x, y: 1.95, z: -0.2, s: 'metal' }));
    for (let z = -1.7; z <= 1.31; z += 0.6) kit.box(1.5, 0.04, 0.05, C.grey, { y: 1.95, z, s: 'metal' });
    kit.rbox(0.62, 0.36, 0.82, 0.1, 0x2d4f7a, { x: -0.42, y: 2.14, z: -1.05, s: 'fabric' });
    kit.rbox(0.72, 0.46, 0.9, 0.14, 0x9b2e24, { x: 0.22, y: 2.19, z: 0.05, s: 'fabric' });
    kit.rbox(0.56, 0.3, 0.7, 0.08, 0xc9a24a, { x: -0.38, y: 2.11, z: 1.0, s: 'fabric' });
    kit.cylinder(0.34, 0.26, 0.2, 18, 0xd8d2c0, { x: 0.52, y: 2.06, z: -1.0, s: 'plastic' });
    kit.ball(0.28, 0xe6dcc4, { x: 0.5, y: 2.22, z: 1.05, sy: 0.7, s: 'fabric' });
    // Rear ladder, lights, bumper.
    [0.62, 0.8].forEach((x) => kit.box(0.04, 1.3, 0.04, C.grey, { x, y: 1.25, z: 2.24, s: 'metal' }));
    for (let y = 0.75; y < 1.9; y += 0.22) kit.box(0.2, 0.03, 0.03, C.grey, { x: 0.71, y, z: 2.24, s: 'metal' });
    [-0.74, 0.42].forEach((x) => kit.rbox(0.18, 0.4, 0.05, 0.03, C.tail, { x, y: 0.92, z: 2.2, s: 'light' }));
    kit.box(0.52, 0.13, 0.03, 0xefece2, { y: 0.62, z: 2.23, s: 'plastic' });
    kit.box(0.42, 0.05, 0.035, 0x1d2a44, { y: 0.62, z: 2.235 });
    return kit.build();
  },

  pickup() {
    const kit = new Kit();
    [-0.8, 0.8].forEach((x) => [-1.3, 1.3].forEach((z) => kit.wheel(x, z, 0.35)));
    kit.rbox(1.76, 0.56, 4.2, 0.14, C.offWhite, { y: 0.62, s: 'paint' });
    kit.rbox(1.7, 0.82, 1.6, 0.16, C.offWhite, { y: 1.28, z: -1.2, s: 'paint' });
    kit.box(1.5, 0.38, 0.05, C.glass, { y: 1.4, z: -0.39, s: 'glass' });
    kit.box(1.72, 0.34, 1.2, C.glass, { y: 1.4, z: -1.3, s: 'glass' });
    [-0.84, 0.84].forEach((x) => kit.rbox(0.08, 0.42, 2.4, 0.03, C.offWhite, { x, y: 1.1, z: 0.85, s: 'paint' }));
    kit.rbox(1.76, 0.42, 0.08, 0.03, C.offWhite, { y: 1.1, z: 2.06, s: 'paint' });
    // Sacks of maize and charcoal, a bunch of plantains.
    [
      [-0.4, 1.15, 0.4, 0xd8cdb0],
      [0.4, 1.18, 0.5, 0xc7b791],
      [0, 1.15, 1.4, 0xd8cdb0],
      [0.1, 1.55, 0.8, 0x8a7a62],
    ].forEach(([x, y, z, color]) => kit.rbox(0.72, 0.46, 0.56, 0.2, color, { x, y, z, s: 'fabric' }));
    kit.rbox(0.5, 0.16, 0.2, 0.07, 0xa2b23a, { x: -0.45, y: 1.55, z: 1.4, ry: 0.4, s: 'produce' });
    [-0.8, 0.8].forEach((x) => kit.rbox(0.14, 0.3, 0.05, 0.03, C.tail, { x, y: 1.0, z: 2.11, s: 'light' }));
    kit.box(0.52, 0.13, 0.03, 0xefece2, { y: 0.55, z: 2.12, s: 'plastic' });
    kit.rbox(1.8, 0.18, 0.16, 0.05, C.chrome, { y: 0.36, z: 2.1, s: 'chrome' });
    return kit.build();
  },

  tricycle() {
    const kit = new Kit();
    kit.wheel(-0.72, 0.55, 0.32);
    kit.wheel(0.72, 0.55, 0.32);
    kit.wheel(0, -1.35, 0.3, 0.14);
    kit.rbox(1.5, 0.7, 1.6, 0.06, C.green, { y: 0.86, z: 0.55, s: 'paint' });
    kit.box(1.54, 0.06, 1.64, C.greenDark, { y: 1.22, z: 0.55, s: 'metal' });
    // Yellow 25-litre jerrycans, a common sight on delivery tricycles.
    for (let x = -0.45; x <= 0.46; x += 0.45) {
      for (let z = 0.15; z <= 0.96; z += 0.4) {
        kit.rbox(0.34, 0.46, 0.26, 0.05, C.yellowCan, { x, y: 1.49, z, s: 'plastic' });
        kit.cylinder(0.045, 0.045, 0.06, 8, 0x2a5aa0, { x: x + 0.09, y: 1.75, z, s: 'plastic' });
      }
    }
    [-0.55, 0.55].forEach((x) => kit.rbox(0.24, 0.11, 0.05, 0.02, C.tail, { x, y: 0.62, z: 1.36, s: 'light' }));
    kit.box(0.42, 0.12, 0.03, 0xefece2, { y: 0.7, z: 1.37, s: 'plastic' });
    kit.rbox(0.42, 0.4, 1.2, 0.1, C.red, { y: 0.62, z: -0.75, s: 'paint' });
    kit.cylinder(0.025, 0.025, 0.8, 6, 0x222222, { y: 1.12, z: -1.1, rz: Math.PI / 2, s: 'metal' });
    person(kit, { shirt: 0x2c5a8a, trousers: 0x2a2a2a, y: 0.7, z: -0.62, seated: true });
    return kit.build();
  },

  zemidjan() {
    const kit = new Kit();
    [0.7, -0.7].forEach((z) => {
      kit.cylinder(0.31, 0.31, 0.12, 18, C.tyre, { y: 0.31, z, rz: Math.PI / 2, s: 'rubber' });
      kit.cylinder(0.2, 0.2, 0.13, 14, C.rim, { y: 0.31, z, rz: Math.PI / 2, s: 'metal' });
    });
    kit.rbox(0.3, 0.3, 1.0, 0.08, 0x2a2a2a, { y: 0.6, z: 0.05, s: 'metal' });
    kit.rbox(0.34, 0.24, 0.5, 0.1, C.red, { y: 0.88, z: -0.3, s: 'paint' });
    kit.rbox(0.3, 0.1, 0.72, 0.04, 0x141414, { y: 0.92, z: 0.32, s: 'rubber' });
    kit.rbox(0.18, 0.07, 0.3, 0.02, C.grey, { y: 0.88, z: 0.78, s: 'metal' });
    kit.rbox(0.22, 0.08, 0.42, 0.03, C.red, { y: 0.66, z: 0.82, rx: -0.25, s: 'paint' });
    kit.rbox(0.16, 0.07, 0.04, 0.015, C.tail, { y: 0.78, z: 1.0, s: 'light' });
    kit.box(0.2, 0.1, 0.02, 0xf4d03f, { y: 0.62, z: 1.04, s: 'plastic' });
    kit.cylinder(0.045, 0.05, 0.7, 10, C.chrome, { x: 0.2, y: 0.42, z: 0.35, rx: Math.PI / 2 - 0.08, s: 'chrome' });
    kit.cylinder(0.02, 0.02, 0.84, 6, 0x1e1e1e, { y: 1.13, z: -0.58, rz: Math.PI / 2, s: 'metal' });
    kit.cylinder(0.025, 0.025, 0.5, 6, C.grey, { y: 0.88, z: -0.62, rx: 0.35, s: 'metal' });
    // Zémidjan rider: yellow shirt, dark trousers, helmet; arms on the handlebar.
    [-1, 1].forEach((side) => {
      kit.rbox(0.16, 0.5, 0.18, 0.06, C.navy, { x: side * 0.2, y: 0.8, z: 0.1, rx: 0.4, s: 'fabric' });
      kit.rbox(0.11, 0.48, 0.11, 0.05, 0xe7bd1d, { x: side * 0.3, y: 1.28, z: -0.22, rx: -0.95, s: 'fabric' });
    });
    person(kit, { shirt: 0xe7bd1d, trousers: C.navy, y: 0.76, z: 0.16, helmet: 0x1c1c1c });
    return kit.build();
  },

  market() {
    const kit = new Kit();
    [-0.85, 0.85].forEach((x) =>
      [-0.6, 0.6].forEach((z) => kit.box(0.06, 1.95, 0.06, 0x4e3c2c, { x, y: 0.97, z, s: 'wood' })),
    );
    kit.box(1.78, 0.07, 1.12, C.woodLight, { y: 0.85, s: 'wood' });
    kit.box(1.72, 0.5, 0.05, C.wood, { y: 0.58, z: 0.53, s: 'wood' });
    kit.rbox(0.52, 0.34, 0.42, 0.04, 0xb88a52, { x: -0.5, y: 0.17, z: 0.2, s: 'wood' });
    // Enamel basins piled with tomatoes, oranges and onions.
    [
      [0xe03a22, 0x2c5a8a],
      [0xe5781c, 0xe8e2d2],
      [0xc9a45a, 0x2f6e45],
    ].forEach(([fruit, basin], column) => {
      const x = -0.55 + column * 0.55;
      kit.cylinder(0.25, 0.19, 0.12, 20, basin, { x, y: 0.95, s: 'chrome' });
      [
        [-0.1, 1.04, 0.06],
        [0.1, 1.04, 0.06],
        [0, 1.04, -0.1],
        [0.02, 1.14, 0],
        [-0.12, 1.04, -0.08],
      ].forEach(([dx, y, dz]) => kit.ball(0.085, fruit, { x: x + dx, y, z: dz, s: 'produce' }));
    });
    // Faded striped tarpaulin.
    const stripes = [0xa8261f, 0xd9b24a, 0x2f6e45, 0x2c5a8a, 0xd9b24a, 0xa8261f];
    stripes.forEach((color, index) => {
      kit.box(0.32, 0.04, 1.5, color, { x: -0.8 + index * 0.32, y: 1.96, rx: 0.06, s: 'fabric' });
      kit.box(0.32, 0.22, 0.02, color, { x: -0.8 + index * 0.32, y: 1.84, z: 0.76, s: 'fabric' });
    });
    return kit.build();
  },

  worksite() {
    const kit = new Kit();
    // Pile of sand, traffic cones and a red-and-white barrier: low enough to jump.
    kit.cone(0.6, 0.34, 14, C.sand, { z: -0.35, y: 0.17, s: 'sand' });
    kit.cone(0.32, 0.2, 10, 0xbf905d, { x: 0.25, z: -0.15, y: 0.1, s: 'sand' });
    [-0.72, 0.72].forEach((x) => {
      kit.box(0.48, 0.05, 0.48, 0x2a2a2a, { x, y: 0.025, s: 'rubber' });
      kit.cone(0.21, 0.72, 16, C.orange, { x, y: 0.41, s: 'plastic' });
      kit.cylinder(0.13, 0.155, 0.1, 16, 0xeeeeea, { x, y: 0.36, s: 'plastic' });
      kit.cylinder(0.07, 0.09, 0.07, 16, 0xeeeeea, { x, y: 0.6, s: 'plastic' });
    });
    [-0.5, 0.5].forEach((x) => kit.box(0.05, 0.6, 0.05, 0x4e3c2c, { x, y: 0.3, z: 0.05, s: 'wood' }));
    kit.box(1.2, 0.18, 0.04, 0xeeeeea, { y: 0.62, z: 0.08, s: 'paint' });
    for (let x = -0.45; x <= 0.46; x += 0.3) kit.box(0.12, 0.18, 0.045, 0xc22a20, { x, y: 0.62, z: 0.08, s: 'paint' });
    [-0.5, 0.5].forEach((x) => kit.ball(0.06, 0xffa000, { x, y: 0.76, z: 0.08, s: 'light' }));
    return kit.build();
  },

  gate() {
    const kit = new Kit();
    // Height barrier: slide under the bar.
    [-0.92, 0.92].forEach((x) => {
      kit.box(0.15, 2.1, 0.15, C.taxi, { x, y: 1.05, s: 'paint' });
      for (let y = 0.15; y < 1.5; y += 0.3) kit.box(0.16, 0.12, 0.16, 0x1d1b19, { x, y, s: 'paint' });
      kit.ball(0.075, C.tail, { x, y: 2.16, s: 'light' });
      kit.box(0.4, 0.06, 0.4, 0x6e6e6a, { x, y: 0.03, s: 'concrete' });
    });
    kit.rbox(2.0, 0.42, 0.12, 0.03, C.cream, { y: 1.76, s: 'paint' });
    for (let x = -0.7; x <= 0.71; x += 0.47) kit.box(0.24, 0.42, 0.13, C.red, { x, y: 1.76, s: 'paint' });
    return kit.build();
  },

  coin() {
    const kit = new Kit();
    kit.cylinder(0.3, 0.3, 0.07, 28, 0xd9a520, { rx: Math.PI / 2, s: 'gold' });
    kit.cylinder(0.23, 0.23, 0.09, 28, 0xf1c232, { rx: Math.PI / 2, s: 'gold' });
    return kit.build();
  },

  // Houses face +x: the left side of the road uses them as is, the right side is rotated by π.
  house: () => house({ wall: 0xe4cf9e, band: 0xa8492c, shutter: 0x2c5a8a }),
  house2: () => house({ wall: 0xd7e0d4, band: 0x2f6e45, shutter: 0x2f6e45 }),
  house3: () => house({ wall: 0xe8b9a0, band: 0x2c5a8a, shutter: 0x7a4e2c, storey: true }),
  shop: () => shop({ wall: 0xeadcc0, sign: 0, awning: 0xd9a520 }),
  shop2: () => shop({ wall: 0xc4dce6, sign: 1, awning: 0xa8261f }),
  shop3: () => shop({ wall: 0xf0e2b8, sign: 3, awning: 0x2f6e45 }),
  shop4: () => shop({ wall: 0xe3d3c2, sign: 2, awning: 0x2c5a8a }),
  shop5: () => shop({ wall: 0xd9e3cf, sign: 4, awning: 0xd9692f }),
  shop6: () => shop({ wall: 0xeadcc0, sign: 5, awning: 0x7a4e2c }),

  // Painted compound wall between two plots.
  wall() {
    const kit = new Kit();
    kit.box(0.24, 1.8, 8.4, 0xe9dcc0, { y: 0.9, s: 'plaster' });
    kit.box(0.26, 0.55, 8.42, 0xb85d38, { y: 0.27, s: 'plaster' });
    kit.box(0.34, 0.08, 8.5, 0xcfc4ad, { y: 1.84, s: 'concrete' });
    // Metal gate.
    kit.box(0.06, 1.6, 1.6, 0x2c5a8a, { x: 0.13, y: 0.82, z: 1.5, s: 'metal' });
    for (let z = 0.8; z <= 2.2; z += 0.14) kit.box(0.07, 1.5, 0.025, 0x23476d, { x: 0.15, y: 0.82, z, s: 'metal' });
    [0.62, 2.38].forEach((z) => kit.box(0.34, 2.0, 0.34, 0xe9dcc0, { y: 1.0, z, s: 'plaster' }));
    return kit.build();
  },

  palm: () => palm(5, 0.07, 1),
  palm2: () => palm(6, -0.05, 2),

  neem() {
    const kit = new Kit();
    kit.cylinder(0.14, 0.2, 2.2, 9, C.trunk, { y: 1.1, s: 'bark' });
    kit.cylinder(0.08, 0.11, 1.3, 7, C.trunk, { x: 0.35, y: 2.3, rz: -0.5, s: 'bark' });
    kit.cylinder(0.08, 0.11, 1.2, 7, C.trunk, { x: -0.3, y: 2.3, z: 0.2, rz: 0.55, rx: 0.2, s: 'bark' });
    // Painted base, a habit on Lomé streets.
    kit.cylinder(0.21, 0.22, 0.7, 9, 0xe8e2d2, { y: 0.35, s: 'plaster' });
    const random = seeded(31);
    const center = new THREE.Vector3(0, 3.3, 0);
    // Dense inner crown so the cards never read as flat planes from up close.
    kit.ball(0.9, 0x2f4a24, { y: 3.25, sx: 1.15, sy: 0.78, sz: 1.15, s: 'leaf' }, 1);
    kit.ball(0.7, 0x35532a, { x: 0.55, y: 3.55, z: 0.2, sy: 0.8, s: 'leaf' }, 1);
    kit.ball(0.65, 0x2b4421, { x: -0.5, y: 3.5, z: -0.3, sy: 0.8, s: 'leaf' }, 1);
    for (let index = 0; index < 12; index += 1) {
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(1 - random() * 1.4);
      const offset = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * 1.25,
        Math.cos(phi) * 0.85 - 0.15,
        Math.sin(phi) * Math.sin(theta) * 1.25,
      );
      const size = 1.2 + random() * 0.5;
      const transform = {
        x: center.x + offset.x,
        y: center.y + offset.y,
        z: center.z + offset.z,
        rx: random() * Math.PI,
        ry: random() * Math.PI,
        rz: random() * Math.PI,
      };
      // Both faces are real triangles with the same outward normal: no dark back faces.
      kit.addTextured('canopy', foliageCard(size, size, offset), transform);
      kit.addTextured('canopy', foliageCard(size, size, offset, true), transform);
    }
    return kit.build();
  },

  // Concrete electricity pole with a sagging cable to the next pole (12 m away, towards -z).
  pole() {
    const kit = new Kit();
    kit.cylinder(0.08, 0.13, 7.2, 8, 0xb9b3a6, { y: 3.6, s: 'concrete' });
    kit.box(1.2, 0.1, 0.1, 0x7d7a72, { y: 6.8, s: 'metal' });
    [-0.5, 0, 0.5].forEach((x) => kit.cylinder(0.035, 0.045, 0.14, 6, 0xd8d4c8, { x, y: 6.92, s: 'plastic' }));
    [-0.5, 0, 0.5].forEach((x, index) => {
      const points = [];
      for (let step = 0; step <= 12; step += 1) {
        const t = step / 12;
        points.push(new THREE.Vector3(x, 6.98 - Math.sin(t * Math.PI) * (0.55 + index * 0.08), -t * 12));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.014, 3, false);
      kit.add(tube, 0x1b1a18, { s: 'rubber' });
    });
    return kit.build();
  },

  skyline() {
    const kit = new Kit();
    const haze = new THREE.Color('#e6d0b4');
    const buildings = [];
    const palette = [0xb7a58e, 0xd6c3a0, 0xc28f72, 0x9fa7aa, 0xe0d2b4];
    let seed = 3;
    const next = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    [-1, 1].forEach((side) => {
      for (let index = 0; index < 16; index += 1) {
        const width = 5 + next() * 7;
        const height = 3 + next() * (index % 5 === 0 ? 12 : 6);
        buildings.push([side * (6 + index * 7.5 + next() * 3), width, height, palette[Math.floor(next() * palette.length)]]);
      }
    });
    buildings.forEach(([x, width, height, color]) => {
      // Colours are pre-blended with the haze: the skyline sits 100 m away, beyond the fog.
      const hazed = new THREE.Color(color).lerp(haze, 0.55).getHex();
      kit.box(width, height, 4, hazed, { x, y: height / 2 });
      for (let row = 1.4; row < height - 0.6; row += 1.6) {
        kit.box(width * 0.82, 0.32, 4.05, new THREE.Color(hazed).multiplyScalar(0.86).getHex(), { x, y: row });
      }
    });
    // Tall hotel tower on the horizon, as seen from the Lomé boulevards.
    const tower = new THREE.Color(0xa9b4bb).lerp(haze, 0.45).getHex();
    kit.box(5, 26, 5, tower, { x: -19, y: 13 });
    kit.box(6.2, 1.4, 6.2, new THREE.Color(tower).multiplyScalar(1.05).getHex(), { x: -19, y: 26.5 });
    kit.box(0.3, 4, 0.3, new THREE.Color(tower).multiplyScalar(0.85).getHex(), { x: -19, y: 29 });
    for (let row = 1.5; row < 25; row += 1.4) {
      kit.box(4.2, 0.35, 5.05, new THREE.Color(tower).multiplyScalar(0.82).getHex(), { x: -19, y: row });
    }
    return kit.build().map((part) => ({ ...part, material: 'far' }));
  },
};

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

// Foliage cards get normals pointing away from the canopy centre, so the tree is lit like a volume
// instead of showing random bright and dark planes.
function foliageCard(width, height, offset, back = false) {
  const geometry = new THREE.PlaneGeometry(width, height);
  if (back) geometry.rotateY(Math.PI);
  geometry.userData.fixedNormal = offset.clone().normalize();
  return geometry;
}

function house({ wall, band, shutter, storey = false }) {
  const kit = new Kit();
  const height = storey ? 4.6 : 2.6;
  kit.box(3, height, 3, wall, { y: height / 2, s: 'plaster' });
  kit.box(3.02, 0.85, 3.02, band, { y: 0.42, s: 'plaster' });
  kit.box(3.04, 0.08, 3.04, 0xd4c8b0, { y: 0.87, s: 'concrete' });
  // Corrugated tin roof with overhang, or a flat roof with parapet for the storey house.
  if (storey) {
    kit.box(3.1, 0.25, 3.1, 0xd4c8b0, { y: height + 0.12, s: 'concrete' });
    kit.box(1.6, 0.06, 2.6, 0x5a5550, { x: 1.55, y: 2.45, s: 'concrete' });
    for (let z = -1.1; z <= 1.11; z += 0.22) kit.box(0.04, 0.9, 0.04, 0x2a2a2a, { x: 2.32, y: 2.93, z, s: 'metal' });
    kit.box(0.05, 0.05, 2.6, 0x2a2a2a, { x: 2.32, y: 3.36, s: 'metal' });
  } else {
    kit.box(3.7, 0.06, 3.6, C.tin, { y: height + 0.12, rz: 0.09, s: 'tin' });
    kit.box(3.72, 0.07, 0.06, C.rust, { y: height + 0.1, z: 1.8, rz: 0.09, s: 'tin' });
  }
  // Door with a metal frame, louvred shutters and a security grille.
  kit.box(0.06, 1.9, 0.9, 0x6b3f22, { x: 1.51, y: 0.95, z: 0.6, s: 'wood' });
  kit.box(0.07, 0.08, 1.0, 0x3a3a3a, { x: 1.52, y: 1.92, z: 0.6, s: 'metal' });
  const windows = storey ? [[1.4, -0.7], [3.4, -0.7], [3.4, 0.6]] : [[1.45, -0.7]];
  windows.forEach(([y, z]) => {
    kit.box(0.05, 0.8, 0.7, C.glass, { x: 1.51, y, z, s: 'glass' });
    for (let dy = -0.3; dy <= 0.31; dy += 0.15) kit.box(0.06, 0.06, 0.3, shutter, { x: 1.53, y: y + dy, z: z - 0.5, s: 'paint' });
    for (let dy = -0.3; dy <= 0.31; dy += 0.15) kit.box(0.06, 0.06, 0.3, shutter, { x: 1.53, y: y + dy, z: z + 0.5, s: 'paint' });
    for (let dz = -0.28; dz <= 0.29; dz += 0.14) kit.box(0.02, 0.8, 0.02, 0x2a2a2a, { x: 1.55, y, z: z + dz, s: 'metal' });
    kit.box(0.14, 0.05, 0.84, 0xd4c8b0, { x: 1.55, y: y - 0.42, z, s: 'concrete' });
  });
  // Side window seen from the road.
  kit.box(0.7, 0.7, 0.05, C.glass, { x: 0.4, y: 1.5, z: 1.51, s: 'glass' });
  kit.box(0.24, 0.7, 0.06, shutter, { x: -0.1, y: 1.5, z: 1.52, s: 'paint' });
  kit.box(0.24, 0.7, 0.06, shutter, { x: 0.9, y: 1.5, z: 1.52, s: 'paint' });
  // Water tank on the roof.
  kit.cylinder(0.35, 0.35, 0.7, 12, 0x2c2c2c, { x: -0.8, y: height + 0.5, z: -0.8, s: 'plastic' });
  return kit.build();
}

function shop({ wall, sign, awning }) {
  const kit = new Kit();
  kit.box(3, 2.7, 3, wall, { y: 1.35, s: 'plaster' });
  kit.box(3.02, 0.45, 3.02, 0x8f8a80, { y: 0.22, s: 'concrete' });
  kit.box(3.1, 0.12, 3.1, 0xd4c8b0, { y: 2.76, s: 'concrete' });
  // Open shopfront, shelves of goods, corrugated awning on two posts.
  kit.box(0.05, 1.7, 2.3, 0x2b211a, { x: 1.51, y: 1.15, s: 'wood' });
  [0.75, 1.25, 1.75].forEach((y) => kit.box(0.32, 0.04, 2.2, C.wood, { x: 1.36, y, s: 'wood' }));
  const goods = [0xa8261f, 0x2c5a8a, 0xe2ad1e, 0x6d8f3a, 0xe5781c, 0xe8e6df];
  [0.86, 1.36, 1.86].forEach((y, row) => {
    for (let index = 0; index < 6; index += 1) {
      kit.box(0.2, 0.18, 0.28, goods[(index + row * 2) % goods.length], {
        x: 1.38,
        y,
        z: -0.85 + index * 0.34,
        s: 'plastic',
      });
    }
  });
  kit.box(1.3, 0.06, 3.0, awning, { x: 2.1, y: 2.15, rz: -0.2, s: 'tin' });
  [-1.35, 1.35].forEach((z) => kit.cylinder(0.04, 0.04, 2.0, 6, 0x4e3c2c, { x: 2.68, y: 1.0, z, s: 'wood' }));
  // Plastic chairs and a crate in front of the shop.
  [[2.1, -0.9, 0xa8261f], [2.25, 0.2, 0x2c5a8a]].forEach(([x, z, color]) => {
    kit.box(0.42, 0.05, 0.42, color, { x, y: 0.45, z, s: 'plastic' });
    kit.box(0.05, 0.42, 0.42, color, { x: x - 0.2, y: 0.7, z, rz: -0.12, s: 'plastic' });
    [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]].forEach(([dx, dz]) =>
      kit.box(0.04, 0.45, 0.04, color, { x: x + dx, y: 0.22, z: z + dz, s: 'plastic' }),
    );
  });
  kit.rbox(0.45, 0.3, 0.35, 0.03, 0xc9a24a, { x: 1.85, y: 0.15, z: 1.0, s: 'plastic' });
  // Painted sign board above the awning.
  kit.box(0.08, 0.72, 2.9, 0x2a2622, { x: 1.53, y: 2.5, s: 'wood' });
  const { u0, u1, v0, v1 } = signUv(sign % SIGN_COUNT);
  const board = new THREE.PlaneGeometry(2.8, 0.64);
  const uv = board.attributes.uv;
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index, uv.getX(index) ? u1 : u0, uv.getY(index) ? v1 : v0);
  }
  kit.addTextured('sign', board, { x: 1.58, y: 2.5, ry: Math.PI / 2 });
  return kit.build();
}

// Coconut palm: curved, ringed trunk and textured fronds with a folded midrib.
function palm(segments, curve, seed) {
  const kit = new Kit();
  const random = seeded(seed * 17);
  let x = 0;
  let y = 0;
  for (let index = 0; index < segments; index += 1) {
    const lean = curve + index * 0.03 * Math.sign(curve || 1);
    const radius = 0.17 - index * 0.012;
    kit.cylinder(radius - 0.012, radius, 0.95, 9, index % 2 ? C.trunk : 0x5d4f40, {
      x: x + Math.sin(lean) * 0.47,
      y: y + 0.47,
      rz: -lean,
      s: 'bark',
    });
    kit.cylinder(radius + 0.012, radius + 0.012, 0.07, 9, 0x4a3e32, { x: x + Math.sin(lean) * 0.9, y: y + 0.9, rz: -lean, s: 'bark' });
    x += Math.sin(lean) * 0.95;
    y += Math.cos(lean) * 0.93;
  }
  [[0.12, -0.18, 0.1], [-0.1, -0.2, 0.05], [0.02, -0.17, -0.13], [-0.04, -0.28, 0.12]].forEach(([dx, dy, dz]) =>
    kit.ball(0.12, 0x6a5428, { x: x + dx, y: y + dy, z: dz, s: 'produce' }),
  );
  const count = 11;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + random() * 0.3;
    const length = 2.1 + random() * 0.6;
    const droop = 0.25 + random() * 0.4 + (index % 3 === 0 ? 0.35 : 0);
    kit.addTextured('frond', frondGeometry(length, 1.5, droop), { x, y: y - 0.05, ry: angle });
  }
  return kit.build();
}

// A frond is a strip along +x that arches up then droops, folded in a shallow V along the midrib.
function frondGeometry(length, width, droop) {
  const steps = 6;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const px = t * length;
    const py = Math.sin(t * Math.PI * 0.6) * 0.35 - t * t * droop * length * 0.55;
    [-1, 0, 1].forEach((side, column) => {
      const fold = side === 0 ? 0.08 : 0;
      positions.push(px, py + fold, side * width * 0.5 * (1 - t * 0.35));
      normals.push(0, 1, 0);
      uvs.push(t, column / 2);
    });
  }
  for (let step = 0; step < steps; step += 1) {
    for (let column = 0; column < 2; column += 1) {
      const a = step * 3 + column;
      const b = a + 3;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const cache = new Map();

export function getModelParts(key) {
  if (!cache.has(key)) cache.set(key, builders[key]());
  return cache.get(key);
}

// Creates a renderable for a model key. Geometries are shared; materials come from the library so
// they can be swapped when the quality tier changes.
export function createModel(key, library, { castShadow = false, receiveShadow = false } = {}) {
  const parts = getModelParts(key);
  const meshes = parts.map(({ material, geometry }) => {
    const mesh = new THREE.Mesh(geometry, library.get(material));
    mesh.userData.material = material;
    mesh.castShadow = castShadow && material !== 'far';
    mesh.receiveShadow = receiveShadow;
    if (material === 'frond' || material === 'canopy') mesh.customDepthMaterial = library.depthMaterial(material);
    return mesh;
  });
  if (meshes.length === 1) return meshes[0];
  const group = new THREE.Group();
  meshes.forEach((mesh) => group.add(mesh));
  return group;
}

export function disposeModelCache() {
  cache.forEach((parts) => parts.forEach(({ geometry }) => geometry.dispose()));
  cache.clear();
}

export const SHOP_KEYS = ['shop', 'shop2', 'shop3', 'shop4', 'shop5', 'shop6'];
export const HOUSE_KEYS = ['house', 'house2', 'house3'];

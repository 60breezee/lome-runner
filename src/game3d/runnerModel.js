import * as THREE from 'three';
import { SURFACES } from './materials.js';

// Togo colours: green jersey with a cream band, yellow shorts, red running shoes.
const COLORS = {
  skin: 0x5b3920,
  hair: 0x15100c,
  jersey: 0x2c6b45,
  band: 0xeadcc0,
  shorts: 0xe0a91c,
  shoes: 0xb3261e,
  sole: 0xeeeae2,
  sock: 0xeeeae2,
};

export const RUNNER_HIP_HEIGHT = 0.96;

// Same attribute layout as the merged models, so the runner shares the scene's surface material.
function painted(geometry, color, surface) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  if (part !== geometry) geometry.dispose();
  part.deleteAttribute('uv');
  const count = part.attributes.position.count;
  const tint = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  const surfaces = new Float32Array(count * 4);
  for (let index = 0; index < count; index += 1) {
    colors.set([tint.r, tint.g, tint.b], index * 3);
    surfaces.set(SURFACES[surface], index * 4);
  }
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  part.setAttribute('surface', new THREE.BufferAttribute(surfaces, 4));
  return part;
}

function part(library, geometry, color, surface, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(painted(geometry, color, surface), library.get('surface'));
  mesh.userData.material = 'surface';
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// Capsules read as limbs; the dimensions and pivots are unchanged from the box version.
function capsule(width, length) {
  return new THREE.CapsuleGeometry(width / 2, Math.max(0.01, length - width), 4, 10);
}

function limb(library, pivotX, pivotY, upper, lower, colors, extras = []) {
  const pivot = new THREE.Group();
  pivot.position.set(pivotX, pivotY, 0);
  pivot.add(part(library, capsule(upper.width, upper.length), colors.upper, colors.surface, 0, -upper.length / 2, 0));
  const joint = new THREE.Group();
  joint.position.y = -upper.length;
  joint.add(part(library, capsule(lower.width, lower.length), colors.lower, 'skin', 0, -lower.length / 2, 0));
  extras.forEach((mesh) => joint.add(mesh));
  pivot.add(joint);
  return { pivot, joint };
}

// The runner faces -z, so the camera behind it sees its back like the 2D sprite.
export function createRunnerModel(library) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = RUNNER_HIP_HEIGHT;
  root.add(body);

  body.add(part(library, new THREE.CylinderGeometry(0.25, 0.24, 0.26, 14), COLORS.shorts, 'fabric', 0, -0.02, 0));
  const torso = part(library, new THREE.CylinderGeometry(0.25, 0.22, 0.62, 14), COLORS.jersey, 'fabric', 0, 0.39, 0);
  torso.scale.set(1, 1, 0.62);
  body.add(torso);
  const band = part(library, new THREE.CylinderGeometry(0.255, 0.245, 0.08, 14), COLORS.band, 'fabric', 0, 0.46, 0);
  band.scale.set(1, 1, 0.63);
  body.add(band);
  const shoulders = part(library, new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), COLORS.jersey, 'fabric', 0, 0.68, 0);
  shoulders.scale.set(1.12, 0.32, 0.62);
  body.add(shoulders);
  body.add(part(library, new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), COLORS.skin, 'skin', 0, 0.74, 0));

  const head = new THREE.Group();
  head.position.y = 0.9;
  const skull = part(library, new THREE.SphereGeometry(0.155, 16, 12), COLORS.skin, 'skin');
  skull.scale.set(0.92, 1.08, 1);
  head.add(skull);
  const hair = part(library, new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), COLORS.hair, 'fabric', 0, 0.02, 0.01);
  hair.scale.set(0.95, 1.05, 1.02);
  head.add(hair);
  head.add(part(library, new THREE.SphereGeometry(0.04, 8, 6), COLORS.skin, 'skin', -0.145, 0, 0));
  head.add(part(library, new THREE.SphereGeometry(0.04, 8, 6), COLORS.skin, 'skin', 0.145, 0, 0));
  body.add(head);

  const arm = { width: 0.11, length: 0.3 };
  const forearm = { width: 0.1, length: 0.28 };
  const armColors = { upper: COLORS.skin, lower: COLORS.skin, surface: 'skin' };
  const hand = () => [part(library, new THREE.SphereGeometry(0.06, 8, 6), COLORS.skin, 'skin', 0, -0.3, 0)];
  const leftArm = limb(library, -0.3, 0.64, arm, forearm, armColors, hand());
  const rightArm = limb(library, 0.3, 0.64, arm, forearm, armColors, hand());
  [leftArm, rightArm].forEach(({ pivot }) => {
    const sleeve = part(library, new THREE.CylinderGeometry(0.075, 0.07, 0.12, 10), COLORS.jersey, 'fabric', 0, -0.04, 0);
    pivot.add(sleeve);
  });
  body.add(leftArm.pivot, rightArm.pivot);

  const thigh = { width: 0.16, length: 0.42 };
  const shin = { width: 0.13, length: 0.38 };
  const legColors = { upper: COLORS.skin, lower: COLORS.skin, surface: 'skin' };
  const shoe = () => {
    const upper = part(library, new THREE.CapsuleGeometry(0.075, 0.16, 4, 10), COLORS.shoes, 'fabric', 0, -0.41, -0.05);
    upper.rotation.x = Math.PI / 2;
    const sole = part(library, new THREE.BoxGeometry(0.16, 0.04, 0.3), COLORS.sole, 'rubber', 0, -0.47, -0.05);
    const sock = part(library, new THREE.CylinderGeometry(0.068, 0.068, 0.07, 10), COLORS.sock, 'fabric', 0, -0.34, 0);
    return [upper, sole, sock];
  };
  const leftLeg = limb(library, -0.12, -0.06, thigh, shin, legColors, shoe());
  const rightLeg = limb(library, 0.12, -0.06, thigh, shin, legColors, shoe());
  [leftLeg, rightLeg].forEach(({ pivot }) => {
    pivot.add(part(library, new THREE.CylinderGeometry(0.1, 0.095, 0.16, 12), COLORS.shorts, 'fabric', 0, -0.06, 0));
  });
  body.add(leftLeg.pivot, rightLeg.pivot);

  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg };
}

export function poseRunner(model, pose) {
  const { body, leftArm, rightArm, leftLeg, rightLeg } = model;
  body.rotation.x = pose.lean ?? 0;
  leftLeg.pivot.rotation.x = pose.leftThigh ?? 0;
  rightLeg.pivot.rotation.x = pose.rightThigh ?? 0;
  leftLeg.joint.rotation.x = pose.leftKnee ?? 0;
  rightLeg.joint.rotation.x = pose.rightKnee ?? 0;
  leftArm.pivot.rotation.x = pose.leftShoulder ?? 0;
  rightArm.pivot.rotation.x = pose.rightShoulder ?? 0;
  leftArm.joint.rotation.x = pose.leftElbow ?? 0;
  rightArm.joint.rotation.x = pose.rightElbow ?? 0;
  leftArm.pivot.rotation.z = pose.armSpread ?? 0;
  rightArm.pivot.rotation.z = -(pose.armSpread ?? 0);
}

export function disposeRunnerModel(model) {
  model.root.traverse((object) => {
    if (object.isMesh) object.geometry.dispose();
  });
}

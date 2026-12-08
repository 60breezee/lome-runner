import * as THREE from 'three';

// Late-afternoon sky over the Gulf of Guinea: deep blue zenith, a warm harmattan haze on the horizon
// and a brighter glow towards the sun. The same dome feeds the PMREM environment map, so reflections
// on car paint and glass match the visible sky.
export const SKY_COLORS = {
  zenith: new THREE.Color('#3f7fb8'),
  upper: new THREE.Color('#86b5d6'),
  horizon: new THREE.Color('#f2dcc0'),
  haze: new THREE.Color('#e9c9a2'),
  ground: new THREE.Color('#b0603c'),
  sun: new THREE.Color('#ffd9a0'),
};

// Fog colour = haze seen at road level, so distant buildings melt into the horizon.
export const FOG_COLOR = new THREE.Color('#e6d0b4');

const vertexShader = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = gl_Position.w; // always on the far plane
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 zenith;
uniform vec3 upper;
uniform vec3 horizon;
uniform vec3 haze;
uniform vec3 ground;
uniform vec3 sunColor;
uniform vec3 sunDirection;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float h = direction.y;
  vec3 color = mix(horizon, upper, smoothstep(0.0, 0.22, h));
  color = mix(color, zenith, smoothstep(0.18, 0.75, h));
  // Dusty band hugging the horizon.
  color = mix(color, haze, (1.0 - smoothstep(-0.02, 0.09, abs(h - 0.02))) * 0.55);
  color = mix(color, ground, smoothstep(0.0, -0.12, h));
  float sunAmount = max(dot(direction, sunDirection), 0.0);
  color += sunColor * (pow(sunAmount, 6.0) * 0.22 + pow(sunAmount, 64.0) * 0.35);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createSkyDome(sunDirection, radius = 150) {
  const geometry = new THREE.SphereGeometry(radius, 32, 16);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      zenith: { value: SKY_COLORS.zenith },
      upper: { value: SKY_COLORS.upper },
      horizon: { value: SKY_COLORS.horizon },
      haze: { value: SKY_COLORS.haze },
      ground: { value: SKY_COLORS.ground },
      sunColor: { value: SKY_COLORS.sun },
      sunDirection: { value: sunDirection.clone().normalize() },
    },
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

export function createEnvironment(renderer, sunDirection) {
  const scene = new THREE.Scene();
  const dome = createSkyDome(sunDirection, 50);
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02, 0.1, 100);
  pmrem.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  return target;
}

import * as THREE from 'three';

// Each model is still one merged, vertex-coloured geometry (one draw call per object). A per-vertex
// `surface` attribute carries what a material map would: x = roughness, y = metalness,
// z = emissive strength, w = detail mode (integer part) + detail amount (fractional part).
// Detail modes: 0 none, 1 crépi (plaster), 2 tôle rouillée (rusted tin), 3 salissure (grime).
export const SURFACES = {
  matte: [0.85, 0, 0, 0],
  paint: [0.34, 0.12, 0, 3.12],
  paintMatte: [0.62, 0, 0, 3.3],
  plaster: [0.94, 0, 0, 1.75],
  plasterLight: [0.92, 0, 0, 1.45],
  concrete: [0.9, 0, 0, 1.6],
  tin: [0.5, 0.65, 0, 2.85],
  glass: [0.06, 0.1, 0, 0],
  chrome: [0.22, 1, 0, 0],
  metal: [0.45, 0.8, 0, 3.3],
  rubber: [0.82, 0, 0, 3.2],
  plastic: [0.5, 0, 0, 3.15],
  light: [0.35, 0, 1.6, 0],
  lamp: [0.35, 0, 0.9, 0],
  wood: [0.8, 0, 0, 3.6],
  bark: [0.95, 0, 0, 3.8],
  leaf: [0.88, 0, 0, 3.45],
  fabric: [0.92, 0, 0, 3.25],
  produce: [0.45, 0, 0, 0],
  skin: [0.55, 0, 0, 0],
  sand: [1, 0, 0, 3.7],
  gold: [0.26, 1, 0.18, 0],
};

const surfaceVertex = /* glsl */ `
attribute vec4 surface;
varying vec4 vSurface;
varying vec3 vObjPos;
varying vec3 vObjNormal;
`;

const surfaceFragment = /* glsl */ `
varying vec4 vSurface;
varying vec3 vObjPos;
varying vec3 vObjNormal;
#ifdef SURFACE_DETAIL
uniform sampler2D detailMap;
vec3 sampleDetail(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-4);
  return texture2D(detailMap, p.zy * 0.45).rgb * w.x
    + texture2D(detailMap, p.xz * 0.45).rgb * w.y
    + texture2D(detailMap, p.xy * 0.45).rgb * w.z;
}
#endif
`;

const detailChunk = /* glsl */ `
{
  float mode = floor(vSurface.w + 0.001);
  float amount = vSurface.w - mode;
  #ifdef SURFACE_DETAIL
  if (mode > 0.5) {
    vec3 detail = sampleDetail(vObjPos, normalize(vObjNormal));
    float value = mode < 1.5 ? detail.r : (mode < 2.5 ? detail.g : detail.b);
    diffuseColor.rgb *= clamp(1.0 + (value - 0.5) * 2.2 * amount, 0.35, 1.6);
  }
  #endif
  // Corrugated tin: ridges every ~7 cm read as fine stripes.
  if (mode > 1.5 && mode < 2.5) diffuseColor.rgb *= 0.9 + 0.1 * sin(vObjPos.z * 44.0);
  // Red laterite dust splashed on the base of walls, as on every street in Lomé.
  if (mode > 0.5 && mode < 1.5) {
    float dust = 1.0 - smoothstep(0.02, 0.85, vObjPos.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.58, 0.42), dust * 0.75);
  }
}
`;

function patch(material, { pbr }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: material.userData.detailMap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${surfaceVertex}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;\nvObjPos = position;\nvObjNormal = normal;');
    let fragment = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${surfaceFragment}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${detailChunk}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSurface.z;');
    if (pbr) {
      fragment = fragment
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;');
    }
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = () => `surface-${pbr ? 'pbr' : 'lambert'}-${material.defines?.SURFACE_DETAIL ? 1 : 0}`;
  return material;
}

function surfaceMaterial(kind, detailMap) {
  const options = { vertexColors: true };
  const material =
    kind === 'pbr' ? new THREE.MeshStandardMaterial(options) : new THREE.MeshLambertMaterial(options);
  material.userData.detailMap = detailMap;
  if (detailMap && kind === 'pbr') material.defines = { SURFACE_DETAIL: '' };
  return patch(material, { pbr: kind === 'pbr' });
}

// Materials are swapped in place when the quality tier changes: every mesh records the key of the
// material it uses in userData.material.
export class MaterialLibrary {
  constructor(textures) {
    this.textures = textures;
    this.cache = new Map();
    this.kind = 'pbr';
  }

  setKind(kind) {
    this.kind = kind;
  }

  get(key) {
    const cacheKey = `${this.kind}:${key}`;
    if (!this.cache.has(cacheKey)) this.cache.set(cacheKey, this.create(key));
    return this.cache.get(cacheKey);
  }

  create(key) {
    const pbr = this.kind === 'pbr';
    const { detail, frond, canopy, signs, blob } = this.textures;
    switch (key) {
      case 'surface':
        return surfaceMaterial(this.kind, detail);
      case 'far':
        return new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
      case 'frond':
      case 'canopy': {
        const map = key === 'frond' ? frond : canopy;
        const options = { map, alphaTest: 0.5, side: key === 'frond' ? THREE.DoubleSide : THREE.FrontSide };
        return pbr
          ? new THREE.MeshStandardMaterial({ ...options, roughness: 0.75, metalness: 0 })
          : new THREE.MeshLambertMaterial(options);
      }
      case 'sign':
        return pbr
          ? new THREE.MeshStandardMaterial({ map: signs, roughness: 0.8, metalness: 0 })
          : new THREE.MeshLambertMaterial({ map: signs });
      case 'blob':
        return new THREE.MeshBasicMaterial({
          map: blob,
          transparent: true,
          depthWrite: false,
          color: 0x2a1408,
          opacity: 0.55,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
      default:
        throw new Error(`Matériau inconnu : ${key}`);
    }
  }

  // Alpha-tested foliage needs a matching depth material, otherwise shadows are cast by the full quad.
  depthMaterial(key) {
    const cacheKey = `depth:${key}`;
    if (!this.cache.has(cacheKey)) {
      this.cache.set(
        cacheKey,
        new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: key === 'frond' ? this.textures.frond : this.textures.canopy,
          alphaTest: 0.5,
        }),
      );
    }
    return this.cache.get(cacheKey);
  }

  apply(root) {
    root.traverse((object) => {
      if (!object.isMesh || !object.userData.material) return;
      object.material = this.get(object.userData.material);
    });
  }

  dispose() {
    this.cache.forEach((material) => material.dispose());
    this.cache.clear();
  }
}

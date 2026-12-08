import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// "Haute" tier only (loaded on demand): a very light bloom on lights and the bright sky, then a
// warm afternoon grade and a soft vignette, applied after tone mapping in a single cheap pass.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    vignette: { value: 0.28 },
    warmth: { value: 0.035 },
    contrast: { value: 1.04 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float vignette;
    uniform float warmth;
    uniform float contrast;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      vec3 graded = (color.rgb - 0.5) * contrast + 0.5;
      graded += vec3(warmth, warmth * 0.35, -warmth * 0.6);
      float luminance = dot(graded, vec3(0.2126, 0.7152, 0.0722));
      // Lift the shadows slightly towards a warm brown instead of pure black.
      graded = mix(graded, graded + vec3(0.02, 0.012, 0.0), 1.0 - smoothstep(0.0, 0.35, luminance));
      vec2 centered = vUv - 0.5;
      float falloff = smoothstep(0.85, 0.25, length(centered * vec2(1.0, 1.15)));
      graded *= mix(1.0 - vignette, 1.0, falloff);
      gl_FragColor = vec4(clamp(graded, 0.0, 1.0), color.a);
    }
  `,
};

export function createComposer(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: renderer.capabilities.isWebGL2 === false ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.35, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(GradeShader));
  return {
    render: () => composer.render(),
    setSize: (width, height, pixelRatio) => {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    dispose: () => {
      composer.dispose();
      target.dispose();
      bloom.dispose();
    },
  };
}

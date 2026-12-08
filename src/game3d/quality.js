// Quality tiers for the 3D engine. "auto" picks a tier from the device and the GPU, then steps down
// on its own when the frame rate stays under 45 fps; a tier chosen by the player is never changed.
export const QUALITY_CHOICES = [
  { id: 'auto', label: 'Auto' },
  { id: 'bas', label: 'Basse' },
  { id: 'moyen', label: 'Moyenne' },
  { id: 'haut', label: 'Haute' },
];

export const TIERS = ['bas', 'moyen', 'haut'];

export const TIER_SETTINGS = {
  // Weak phones, software rendering: no shadow map, Lambert shading, blob shadows only.
  bas: {
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 0,
    materials: 'lambert',
    environment: false,
    postprocessing: false,
    clouds: 2,
    backRow: false,
    blobOpacity: 0.55,
  },
  // Phones, 2015-era integrated GPUs: PBR materials and sky reflections, hard-edged 1024 shadows.
  moyen: {
    maxPixelRatio: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    shadowType: 'pcf',
    materials: 'pbr',
    environment: true,
    postprocessing: false,
    clouds: 3,
    backRow: true,
    blobOpacity: 0.32,
  },
  // Recent desktops and laptops: soft 2048 shadows, light bloom, colour grade and vignette.
  haut: {
    maxPixelRatio: 1.75,
    shadows: true,
    shadowMapSize: 2048,
    shadowType: 'pcfsoft',
    materials: 'pbr',
    environment: true,
    postprocessing: true,
    clouds: 4,
    backRow: true,
    blobOpacity: 0.28,
  },
};

const STORAGE_KEY = 'lomeRunner.qualite';

export function loadQualityChoice() {
  const fromUrl = new URLSearchParams(window.location.search).get('qualite');
  if (fromUrl && QUALITY_CHOICES.some(({ id }) => id === fromUrl)) return fromUrl;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (QUALITY_CHOICES.some(({ id }) => id === stored)) return stored;
  } catch {
    // Stockage indisponible : on reste en automatique.
  }
  return 'auto';
}

export function saveQualityChoice(choice) {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Le choix vaut pour la session si le stockage est indisponible.
  }
}

function readGpuName(renderer) {
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch {
    return '';
  }
}

function isMobileDevice() {
  if (navigator.userAgentData?.mobile) return true;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  // iPadOS reports itself as a Mac.
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

export function detectTier(renderer) {
  const gpu = readGpuName(renderer);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(gpu)) return { tier: 'bas', gpu };
  if (isMobileDevice()) {
    const capable =
      /Apple GPU|Apple A1[4-9]|Apple M/i.test(gpu) ||
      /Adreno \(TM\) (6[4-9]\d|[7-9]\d\d)/i.test(gpu) ||
      /Mali-G(7[1-9]|[6-9]\d\d)|Immortalis|Xclipse/i.test(gpu) ||
      (/Apple/i.test(gpu) && cores >= 6);
    return { tier: capable && memory >= 3 ? 'moyen' : 'bas', gpu };
  }
  // Intel HD/Iris (e.g. MacBook 2015): PBR is fine, but soft shadows and post-processing are not.
  if (/Intel/i.test(gpu) && !/Iris\(R\) Xe|Arc/i.test(gpu)) return { tier: 'moyen', gpu };
  if (cores <= 2 || memory <= 2) return { tier: 'moyen', gpu };
  return { tier: 'haut', gpu };
}

// Averages frame times during play and requests one step down when the game runs under 45 fps
// for two consecutive 2-second windows.
export class FrameRateMonitor {
  constructor({ threshold = 45, windowMs = 2000, strikes = 2, onSlow }) {
    this.threshold = threshold;
    this.windowMs = windowMs;
    this.strikes = strikes;
    this.onSlow = onSlow;
    this.reset();
  }

  reset() {
    this.elapsedMs = 0;
    this.frames = 0;
    this.slowWindows = 0;
    this.lastSample = 0;
  }

  // `rawDelta` is the real time since the previous frame (not clamped by the game loop).
  sample(rawDelta, active) {
    if (!active || rawDelta > 1500) {
      // Pauses, menus and tab switches (one huge gap) are not representative; a steady 1–5 fps is.
      this.elapsedMs = 0;
      this.frames = 0;
      return;
    }
    this.elapsedMs += rawDelta;
    this.frames += 1;
    if (this.elapsedMs < this.windowMs) return;
    const fps = (this.frames * 1000) / this.elapsedMs;
    this.lastSample = fps;
    this.elapsedMs = 0;
    this.frames = 0;
    this.slowWindows = fps < this.threshold ? this.slowWindows + 1 : 0;
    if (this.slowWindows >= this.strikes) {
      this.slowWindows = 0;
      this.onSlow?.(fps);
    }
  }
}

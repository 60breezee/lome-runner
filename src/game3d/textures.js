import * as THREE from 'three';

// Photographic CC0 textures (Poly Haven, see ASSETS-LICENSES.md) are composited at start-up with
// procedural detail drawn on canvas. If a file cannot load (offline first visit, blocked request),
// every builder falls back to a purely procedural version so the game always starts.
const TEXTURE_FILES = {
  asphalt: 'asphalte.webp',
  asphaltNormal: 'asphalte-normal.webp',
  laterite: 'laterite.webp',
  lateriteNormal: 'laterite-normal.webp',
  pavers: 'paves.webp',
  paversNormal: 'paves-normal.webp',
  detail: 'details.webp',
};

function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export async function loadTextureImages(baseUrl = import.meta.env.BASE_URL) {
  const entries = await Promise.all(
    Object.entries(TEXTURE_FILES).map(async ([key, file]) => [key, await loadImage(`${baseUrl}textures/${file}`)]),
  );
  return Object.fromEntries(entries);
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasTexture(canvas, { repeatX = 1, repeatY = 1, color = true, wrap = true } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function imageTexture(image, { repeatX = 1, repeatY = 1, color = true } = {}) {
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function speckle(context, width, height, count, colors, maxSize, random = Math.random) {
  for (let index = 0; index < count; index += 1) {
    context.fillStyle = colors[index % colors.length];
    const size = 1 + random() * maxSize;
    context.fillRect(random() * width, random() * height, size, size);
  }
}

function tile(context, image, x, y, width, height, tileWidth, tileHeight) {
  for (let ty = y; ty < y + height; ty += tileHeight) {
    for (let tx = x; tx < x + width; tx += tileWidth) context.drawImage(image, tx, ty, tileWidth, tileHeight);
  }
}

// The road tile covers the full road width and `tileLength` world units along it.
export function createRoadTexture({ roadWidth, laneWidth, tileLength, repeatY, images }) {
  const width = 512;
  const height = 2048;
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d');
  const random = seededRandom(7);
  const pxPerUnitX = width / roadWidth;
  const pxPerUnitY = height / tileLength;

  if (images.asphalt) {
    // One photo tile ≈ 3 m of asphalt; slightly warmed and darkened like sun-baked tar.
    const tileSize = 3 * pxPerUnitX;
    context.filter = 'saturate(0.55) brightness(0.86) sepia(0.12)';
    tile(context, images.asphalt, 0, 0, width, height, tileSize, 3 * pxPerUnitY);
    context.filter = 'none';
  } else {
    context.fillStyle = '#3b3a38';
    context.fillRect(0, 0, width, height);
    speckle(context, width, height, 9000, ['#45443f', '#34332f', '#4c4a45'], 2.5, random);
  }

  // Darker, polished wheel tracks in the middle of each lane.
  [-1, 0, 1].forEach((lane) => {
    [-0.55, 0.55].forEach((offset) => {
      const x = width / 2 + (lane * laneWidth + offset) * pxPerUnitX;
      const gradient = context.createLinearGradient(x - 22, 0, x + 22, 0);
      gradient.addColorStop(0, 'rgba(16,15,14,0)');
      gradient.addColorStop(0.5, 'rgba(16,15,14,0.22)');
      gradient.addColorStop(1, 'rgba(16,15,14,0)');
      context.fillStyle = gradient;
      context.fillRect(x - 22, 0, 44, height);
    });
  });

  // Patched potholes and oil stains.
  for (let index = 0; index < 3; index += 1) {
    const patchWidth = (0.5 + random() * 0.7) * pxPerUnitX;
    const patchHeight = (0.6 + random() * 1.0) * pxPerUnitY;
    const x = random() * (width - patchWidth);
    const y = random() * (height - patchHeight);
    context.fillStyle = `rgba(28,27,25,${0.18 + random() * 0.12})`;
    context.fillRect(x, y, patchWidth, patchHeight);
    context.strokeStyle = 'rgba(80,76,70,0.25)';
    context.lineWidth = 2;
    context.strokeRect(x, y, patchWidth, patchHeight);
  }
  for (let index = 0; index < 7; index += 1) {
    const x = width / 2 + (Math.floor(random() * 3) - 1) * laneWidth * pxPerUnitX;
    const y = random() * height;
    const gradient = context.createRadialGradient(x, y, 2, x, y, 26 + random() * 26);
    gradient.addColorStop(0, 'rgba(8,8,10,0.45)');
    gradient.addColorStop(1, 'rgba(8,8,10,0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.ellipse(x, y, 30, 60, 0, 0, Math.PI * 2);
    context.fill();
  }

  // Manhole cover.
  context.fillStyle = '#2a2826';
  context.strokeStyle = '#5c5750';
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(width * 0.62, height * 0.3, 20, 20 * (pxPerUnitY / pxPerUnitX), 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();

  // Laterite dust blown onto both edges of the tarmac.
  [-1, 1].forEach((side) => {
    const edgeX = side < 0 ? 0 : width;
    const gradient = context.createLinearGradient(edgeX, 0, edgeX - side * 0.85 * pxPerUnitX, 0);
    gradient.addColorStop(0, 'rgba(176,96,56,0.6)');
    gradient.addColorStop(0.45, 'rgba(170,98,62,0.22)');
    gradient.addColorStop(1, 'rgba(170,98,62,0)');
    context.fillStyle = gradient;
    context.fillRect(side < 0 ? 0 : width - 0.85 * pxPerUnitX, 0, 0.85 * pxPerUnitX, height);
  });
  speckle(context, 40, height, 1400, ['rgba(186,104,62,0.5)', 'rgba(150,84,50,0.45)'], 3, random);
  context.save();
  context.translate(width - 40, 0);
  speckle(context, 40, height, 1400, ['rgba(186,104,62,0.5)', 'rgba(150,84,50,0.45)'], 3, random);
  context.restore();

  // Worn road paint: drawn on its own layer, then eroded before compositing.
  const paint = makeCanvas(width, height);
  const paintContext = paint.getContext('2d');
  paintContext.fillStyle = 'rgba(238,232,214,0.92)';
  const dashWidth = 0.12 * pxPerUnitX;
  const dashLength = 3 * pxPerUnitY;
  const dashPeriod = 6 * pxPerUnitY;
  [-0.5, 0.5].forEach((lane) => {
    const x = width / 2 + lane * laneWidth * pxPerUnitX - dashWidth / 2;
    for (let y = 0; y < height; y += dashPeriod) paintContext.fillRect(x, y, dashWidth, dashLength);
  });
  const edge = (roadWidth / 2 - 0.2) * pxPerUnitX;
  paintContext.fillRect(width / 2 - edge - 3, 0, 6, height);
  paintContext.fillRect(width / 2 + edge - 3, 0, 6, height);
  paintContext.globalCompositeOperation = 'destination-out';
  speckle(paintContext, width, height, 14000, ['rgba(0,0,0,0.85)', 'rgba(0,0,0,0.5)'], 3, random);
  context.drawImage(paint, 0, 0);

  return canvasTexture(canvas, { repeatY });
}

export function createRoadNormal(images, repeatX, repeatY) {
  return images.asphaltNormal ? imageTexture(images.asphaltNormal, { repeatX, repeatY, color: false }) : null;
}

export function createCurbTexture(repeatY) {
  const canvas = makeCanvas(32, 128);
  const context = canvas.getContext('2d');
  const random = seededRandom(3);
  context.fillStyle = '#a8332a';
  context.fillRect(0, 0, 32, 64);
  context.fillStyle = '#e6dcc6';
  context.fillRect(0, 64, 32, 64);
  speckle(context, 32, 128, 500, ['rgba(60,40,30,0.22)', 'rgba(255,255,255,0.12)', 'rgba(150,80,50,0.3)'], 2, random);
  const dirt = context.createLinearGradient(0, 0, 32, 0);
  dirt.addColorStop(0, 'rgba(120,70,45,0.35)');
  dirt.addColorStop(1, 'rgba(120,70,45,0)');
  context.fillStyle = dirt;
  context.fillRect(0, 0, 32, 128);
  return canvasTexture(canvas, { repeatY });
}

export function createSidewalkTexture(images, repeatX, repeatY) {
  if (images.pavers) {
    const canvas = makeCanvas(512, 512);
    const context = canvas.getContext('2d');
    context.filter = 'saturate(0.5) brightness(1.3) sepia(0.2)';
    context.drawImage(images.pavers, 0, 0, 512, 512);
    context.filter = 'none';
    context.fillStyle = 'rgba(190,120,80,0.12)';
    context.fillRect(0, 0, 512, 512);
    return canvasTexture(canvas, { repeatX, repeatY });
  }
  const canvas = makeCanvas(128, 128);
  const context = canvas.getContext('2d');
  context.fillStyle = '#cbbca2';
  context.fillRect(0, 0, 128, 128);
  speckle(context, 128, 128, 500, ['#c2b297', '#d4c6ad'], 2);
  return canvasTexture(canvas, { repeatX, repeatY });
}

export function createSidewalkNormal(images, repeatX, repeatY) {
  return images.paversNormal ? imageTexture(images.paversNormal, { repeatX, repeatY, color: false }) : null;
}

export function createGroundTexture(images, repeatX, repeatY) {
  if (images.laterite) {
    const canvas = makeCanvas(512, 512);
    const context = canvas.getContext('2d');
    // Lomé laterite is brighter and more orange than the photographed soil.
    context.filter = 'saturate(1.35) brightness(1.32) hue-rotate(-6deg)';
    context.drawImage(images.laterite, 0, 0, 512, 512);
    context.filter = 'none';
    return canvasTexture(canvas, { repeatX, repeatY });
  }
  const canvas = makeCanvas(256, 256);
  const context = canvas.getContext('2d');
  context.fillStyle = '#b5532f';
  context.fillRect(0, 0, 256, 256);
  speckle(context, 256, 256, 1800, ['#a84a28', '#c2643d', '#9c4423', '#c97a52'], 3);
  return canvasTexture(canvas, { repeatX, repeatY });
}

export function createGroundNormal(images, repeatX, repeatY) {
  return images.lateriteNormal ? imageTexture(images.lateriteNormal, { repeatX, repeatY, color: false }) : null;
}

export function createDetailTexture(images) {
  if (!images.detail) return null;
  const texture = imageTexture(images.detail, { color: false });
  texture.anisotropy = 4;
  return texture;
}

// Coconut palm frond: a rachis with dense, drooping leaflets, transparent background.
export function createFrondTexture() {
  const width = 512;
  const height = 128;
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d');
  const random = seededRandom(11);
  const mid = height / 2;
  const greens = ['#4f7f2e', '#5d8c34', '#46762b', '#6a9a3c', '#7da047', '#3f6b27'];
  for (let index = 0; index < 120; index += 1) {
    const t = index / 120;
    const x = 10 + t * (width - 22);
    const length = (1 - t * 0.7) * (mid - 3) * (0.86 + random() * 0.14);
    [-1, 1].forEach((side) => {
      const dry = random() < 0.05;
      context.strokeStyle = dry ? '#a39256' : greens[Math.floor(random() * greens.length)];
      context.lineWidth = 5 - t * 2.4;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(x, mid);
      const endX = x + length * (0.5 + random() * 0.18);
      const endY = mid + side * length;
      context.quadraticCurveTo(x + length * 0.15, mid + side * length * 0.65, endX, endY);
      context.stroke();
    });
  }
  context.strokeStyle = '#7d7a3c';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(0, mid);
  context.lineTo(width - 6, mid);
  context.stroke();
  const texture = canvasTexture(canvas, { wrap: false });
  texture.anisotropy = 4;
  return texture;
}

// Neem foliage cluster: many small dark leaves in an irregular round mass.
export function createCanopyTexture() {
  const size = 256;
  const canvas = makeCanvas(size, size);
  const context = canvas.getContext('2d');
  const random = seededRandom(23);
  const greens = ['#2f4f22', '#3b5f27', '#456b2c', '#2a4520', '#52773a', '#5f8240'];
  for (let index = 0; index < 1100; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * size * 0.46 * (0.85 + 0.15 * Math.sin(angle * 5));
    const x = size / 2 + Math.cos(angle) * radius;
    const y = size / 2 + Math.sin(angle) * radius * 0.9;
    const shade = radius / (size * 0.46);
    context.fillStyle = greens[Math.min(greens.length - 1, Math.floor((1 - shade) * 2 + random() * 4))];
    context.save();
    context.translate(x, y);
    context.rotate(random() * Math.PI);
    context.beginPath();
    context.ellipse(0, 0, 6 + random() * 3, 2.4, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  return canvasTexture(canvas, { wrap: false });
}

const SIGNS = [
  { bg: '#1f5fa8', fg: '#f4d03f', small: '#f1e3c6', title: 'ALIMENTATION GÉNÉRALE', subtitle: 'La Grâce de Dieu' },
  { bg: '#f2c230', fg: '#b3261e', small: '#1d1d1b', title: 'COIFFURE', subtitle: 'Salon Élégance' },
  { bg: '#b3261e', fg: '#f6efe0', small: '#f4d03f', title: 'QUINCAILLERIE', subtitle: 'du Bon Berger' },
  { bg: '#2f7d4f', fg: '#f6efe0', small: '#f4d03f', title: 'MAQUIS', subtitle: 'Chez Tanti Ama' },
  { bg: '#efe4cc', fg: '#1f5fa8', small: '#b3261e', title: 'TRANSFERT D’ARGENT', subtitle: 'Cabine · Recharges' },
  { bg: '#d9692f', fg: '#1d1d1b', small: '#f6efe0', title: 'COUTURE', subtitle: 'Atelier Akpé' },
];
export const SIGN_COUNT = SIGNS.length;

function fitText(context, text, maxWidth, size, weight, family) {
  let fontSize = size;
  context.font = `${weight} ${fontSize}px ${family}`;
  while (context.measureText(text).width > maxWidth && fontSize > 10) {
    fontSize -= 2;
    context.font = `${weight} ${fontSize}px ${family}`;
  }
}

// Hand-painted shop signs, two columns × three rows in one atlas (one shared material).
export function createSignAtlas() {
  const width = 1024;
  const height = 384;
  const cellWidth = width / 2;
  const cellHeight = height / 3;
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d');
  const random = seededRandom(5);
  const family = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
  SIGNS.forEach((sign, index) => {
    const x = (index % 2) * cellWidth;
    const y = Math.floor(index / 2) * cellHeight;
    context.fillStyle = sign.bg;
    context.fillRect(x, y, cellWidth, cellHeight);
    context.strokeStyle = sign.small;
    context.lineWidth = 5;
    context.strokeRect(x + 8, y + 8, cellWidth - 16, cellHeight - 16);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = sign.fg;
    fitText(context, sign.title, cellWidth - 48, 52, 900, family);
    context.fillText(sign.title, x + cellWidth / 2, y + cellHeight * 0.42);
    context.fillStyle = sign.small;
    fitText(context, sign.subtitle, cellWidth - 80, 30, 700, 'Georgia, "Times New Roman", serif');
    context.fillText(sign.subtitle, x + cellWidth / 2, y + cellHeight * 0.76);
  });
  // Sun-faded paint, drips and dust.
  speckle(context, width, height, 9000, ['rgba(255,250,235,0.16)', 'rgba(60,30,15,0.14)'], 3, random);
  const fade = context.createLinearGradient(0, 0, 0, cellHeight);
  fade.addColorStop(0, 'rgba(255,245,225,0.12)');
  fade.addColorStop(1, 'rgba(90,50,30,0.18)');
  for (let row = 0; row < 3; row += 1) {
    context.save();
    context.translate(0, row * cellHeight);
    context.fillStyle = fade;
    context.fillRect(0, 0, width, cellHeight);
    context.restore();
  }
  const texture = canvasTexture(canvas, { wrap: false });
  texture.anisotropy = 4;
  return texture;
}

export function signUv(index) {
  const column = index % 2;
  const row = Math.floor(index / 2);
  // Canvas row 0 is the top of the image; flipY puts it at v = 1.
  return { u0: column * 0.5, u1: column * 0.5 + 0.5, v0: 1 - (row + 1) / 3, v1: 1 - row / 3 };
}

export function createBlobTexture() {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return canvasTexture(canvas, { wrap: false, color: false });
}

// Soft fair-weather cumulus, lit from above with a warm, dusty underside.
export function createCloudTexture(seed) {
  const width = 512;
  const height = 192;
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d');
  const random = seededRandom(seed);
  const puffs = [];
  for (let index = 0; index < 34; index += 1) {
    const t = random();
    const x = width * (0.12 + t * 0.76);
    const lift = Math.sin(t * Math.PI);
    const radius = 22 + random() * 38 * (0.5 + lift);
    const y = height * 0.72 - lift * (height * 0.34) * random() - radius * 0.2;
    puffs.push([x, y, radius]);
  }
  puffs.forEach(([x, y, radius]) => {
    const gradient = context.createRadialGradient(x, y - radius * 0.25, radius * 0.1, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,253,248,0.9)');
    gradient.addColorStop(0.6, 'rgba(246,238,226,0.55)');
    gradient.addColorStop(1, 'rgba(230,214,196,0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  });
  context.globalCompositeOperation = 'source-atop';
  const shade = context.createLinearGradient(0, height * 0.35, 0, height);
  shade.addColorStop(0, 'rgba(210,190,170,0)');
  shade.addColorStop(1, 'rgba(190,160,140,0.55)');
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  return canvasTexture(canvas, { wrap: false });
}

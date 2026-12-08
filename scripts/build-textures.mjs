// Télécharge les textures CC0 de Poly Haven (1k JPG) et produit les WebP légers de public/textures.
// Usage : npm i --no-save sharp && npm run textures — le résultat est versionné, ce script sert
// seulement à le reproduire (sharp n'est donc pas ajouté aux dépendances du projet).
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, '.cache', 'polyhaven');
const OUT = path.join(ROOT, 'public', 'textures');
const BASE = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k';

const source = (id, map) => ({ id, url: `${BASE}/${id}/${id}_${map}_1k.jpg`, file: `${id}_${map}_1k.jpg` });

async function download({ url, file }) {
  const target = path.join(CACHE, file);
  try {
    await access(target);
    return target;
  } catch {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} → HTTP ${response.status}`);
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    return target;
  }
}

async function webp(input, output, size, quality) {
  await sharp(input).resize(size, size).webp({ quality, effort: 6 }).toFile(path.join(OUT, output));
}

// Recentre la luminance autour de 0,5 avec un contraste fixe : la texture devient un détail neutre.
async function normalizedLuminance(input, size, contrast) {
  const { data } = await sharp(input).resize(size, size).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const value of data) sum += value;
  const mean = sum / data.length;
  let variance = 0;
  for (const value of data) variance += (value - mean) ** 2;
  const std = Math.sqrt(variance / data.length) || 1;
  return data.map((value) => Math.max(0, Math.min(255, Math.round(128 + ((value - mean) / std) * contrast))));
}

async function packedDetail(inputs, output, size) {
  const channels = await Promise.all(inputs.map((input) => normalizedLuminance(input, size, 34)));
  const packed = Buffer.alloc(size * size * 3);
  for (let index = 0; index < size * size; index += 1) {
    packed[index * 3] = channels[0][index];
    packed[index * 3 + 1] = channels[1][index];
    packed[index * 3 + 2] = channels[2][index];
  }
  await sharp(packed, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 82, effort: 6 })
    .toFile(path.join(OUT, output));
}

await mkdir(CACHE, { recursive: true });
await mkdir(OUT, { recursive: true });

const files = {};
for (const [key, id, map] of [
  ['asphaltDiff', 'asphalt_02', 'diff'],
  ['asphaltNor', 'asphalt_02', 'nor_gl'],
  ['lateriteDiff', 'red_laterite_soil_stones', 'diff'],
  ['lateriteNor', 'red_laterite_soil_stones', 'nor_gl'],
  ['paversDiff', 'interlocking_concrete_pavers', 'diff'],
  ['paversNor', 'interlocking_concrete_pavers', 'nor_gl'],
  ['plasterDiff', 'white_plaster_rough_02', 'diff'],
  ['ironDiff', 'worn_corrugated_iron', 'diff'],
]) {
  files[key] = await download(source(id, map));
}

await webp(files.asphaltDiff, 'asphalte.webp', 512, 80);
await webp(files.asphaltNor, 'asphalte-normal.webp', 512, 85);
await webp(files.lateriteDiff, 'laterite.webp', 512, 80);
await webp(files.lateriteNor, 'laterite-normal.webp', 512, 85);
await webp(files.paversDiff, 'paves.webp', 512, 80);
await webp(files.paversNor, 'paves-normal.webp', 256, 85);
// R : crépi, G : tôle rouillée, B : latérite — échantillonné en triplanaire sur les modèles.
await packedDetail([files.plasterDiff, files.ironDiff, files.lateriteDiff], 'details.webp', 512);

console.log(`Textures écrites dans ${path.relative(ROOT, OUT)} :`);
for (const name of (await import('node:fs')).readdirSync(OUT)) {
  const { size } = await readFile(path.join(OUT, name)).then((buffer) => ({ size: buffer.length }));
  console.log(`  ${name.padEnd(24)} ${(size / 1024).toFixed(1)} Ko`);
}

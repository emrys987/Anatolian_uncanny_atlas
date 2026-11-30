// Export the app-aligned Turkey silhouette used by the map and terrain pipeline.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { createGeoBounds, getPolygonRings, rasterizeGeometryMask } from './geo-bounds.mjs';

const defaultRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

export function exportTurkeySilhouette(root = defaultRoot, geo = JSON.parse(readFileSync(resolve(root, 'src/data/geo/turkey.geo.json'), 'utf8'))) {
  const grid = createGeoBounds(geo);
  const coverage = rasterizeGeometryMask(geo, grid, 2);
  const rgba = new Uint8Array(grid.width * grid.height * 4);
  const rgbaBlack = new Uint8Array(grid.width * grid.height * 4);

  for (let index = 0; index < coverage.length; index += 1) {
    const offset = index * 4;
    const alpha = coverage[index] ?? 0;
    rgba[offset] = 255;
    rgba[offset + 1] = 255;
    rgba[offset + 2] = 255;
    rgba[offset + 3] = alpha;
    rgbaBlack[offset] = alpha;
    rgbaBlack[offset + 1] = alpha;
    rgbaBlack[offset + 2] = alpha;
    rgbaBlack[offset + 3] = 255;
  }

  const svgRings = getPolygonRings(geo).map((ring) => ring.map(([lng, lat]) => {
    const [x, y] = grid.geoToPixel(lat, lng);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' '));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid.width} ${grid.height}" width="${grid.width}" height="${grid.height}">\n` +
    `<path fill="#ffffff" fill-rule="evenodd" d="${svgRings.map((ring) => `M${ring.replaceAll(' ', 'L')}Z`).join('')}"/>\n</svg>\n`;

  const assetsDir = resolve(root, 'assets');
  const terrainDir = resolve(root, 'public/terrain');
  mkdirSync(assetsDir, { recursive: true });
  mkdirSync(terrainDir, { recursive: true });
  writeFileSync(resolve(assetsDir, 'turkey-silhouette.png'), PNG.sync.write({ width: grid.width, height: grid.height, data: Buffer.from(rgba) }, { colorType: 6, inputColorType: 6, bitDepth: 8 }));
  writeFileSync(resolve(assetsDir, 'turkey-silhouette-on-black.png'), PNG.sync.write({ width: grid.width, height: grid.height, data: Buffer.from(rgbaBlack) }, { colorType: 6, inputColorType: 6, bitDepth: 8 }));
  writeFileSync(resolve(terrainDir, 'turkey-silhouette.png'), PNG.sync.write({ width: grid.width, height: grid.height, data: Buffer.from(coverage) }, { colorType: 0, inputColorType: 0, bitDepth: 8 }));
  writeFileSync(resolve(assetsDir, 'turkey-silhouette.svg'), svg);
  return { grid, coverage };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { grid } = exportTurkeySilhouette();
  console.log(`Üretildi: ${grid.width}x${grid.height} · ${resolve(defaultRoot, 'assets')} + ${resolve(defaultRoot, 'public/terrain')}`);
}

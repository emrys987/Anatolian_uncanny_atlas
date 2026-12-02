import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

const REGION_IDS = Object.freeze([
  'marmara-trakya', 'ege', 'akdeniz', 'ic-anadolu', 'karadeniz', 'dogu-anadolu', 'guneydogu-anadolu',
]);
const REGION_CAP = 7 * 1024 * 1024;
const TOTAL_CAP = 36 * 1024 * 1024;
const GPU_TARGET = 24 * 1024 * 1024;
const GPU_CAP = 32 * 1024 * 1024;
const REQUIRED_REGION_FILES = ['albedo', 'height', 'normal', 'ao', 'mask'];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isInside(root, path) {
  const rel = relative(root, path);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function expectedGpuBytes(entry) {
  const fullResolutionPixels = entry.textureSize.width * entry.textureSize.height;
  const aoPixels = entry.aoTextureSize.width * entry.aoTextureSize.height;
  const riverPixels = entry.riverTextureSize ? entry.riverTextureSize.width * entry.riverTextureSize.height : 0;
  return Math.ceil((fullResolutionPixels * 4 * 4 + aoPixels * 4 + riverPixels * 4) * (4 / 3));
}

function validatePositiveSize(size, label) {
  assert(size && Number.isInteger(size.width) && size.width >= 2 && Number.isInteger(size.height) && size.height >= 2,
    `${label} dimensions must be integers greater than one.`);
}

export async function verifyRegionAssets({
  manifestPath = resolve(process.cwd(), 'public/terrain/regions/region-detail-manifest.json'),
  assetsRoot = dirname(manifestPath),
  expectedRegionIds = REGION_IDS,
} = {}) {
  const manifestFile = resolve(manifestPath);
  const root = resolve(assetsRoot);
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  assert(manifest && manifest.version === 1 && manifest.source && manifest.regions && typeof manifest.regions === 'object', 'Manifest must use region-detail schema version 1 and include source and region data.');
  assert(manifest.source.product === 'SRTM 1 Arc-Second Global, version 3' && manifest.source.doi && manifest.source.attribution, 'Manifest is missing SRTM product, DOI or attribution.');
  assert(Array.isArray(expectedRegionIds) && expectedRegionIds.length > 0, 'At least one expected region ID must be provided.');
  const regionIds = Object.keys(manifest.regions);
  assert(regionIds.length === expectedRegionIds.length && expectedRegionIds.every((id) => regionIds.includes(id)),
    `Manifest region IDs ${regionIds.join(', ')} do not match expected ${expectedRegionIds.join(', ')}.`);

  let totalBytes = 0;
  const gpuByRegion = {};
  const gpuTargetMetByRegion = {};
  const report = [];
  for (const regionId of expectedRegionIds) {
    assert(REGION_IDS.includes(regionId), `Unknown region ID in verifier request: ${regionId}.`);
    const entry = manifest.regions[regionId];
    assert(entry && entry.id === regionId && entry.bounds && entry.scene && entry.relief && entry.textures, `${regionId}: manifest entry is incomplete.`);
    validatePositiveSize(entry.textureSize, `${regionId} main texture`);
    validatePositiveSize(entry.aoTextureSize, `${regionId} AO texture`);
    if (entry.textures.rivers) validatePositiveSize(entry.riverTextureSize, `${regionId} river texture`);
    assert(entry.resolution && Number.isInteger(entry.resolution.nominalWidth) && Number.isInteger(entry.resolution.textureWidth)
      && typeof entry.resolution.vertexBudgetLimited === 'boolean' && typeof entry.resolution.gpuBudgetLimited === 'boolean'
      && entry.resolution.textureWidth === entry.textureSize.width, `${regionId}: resolution metadata is incomplete or inconsistent.`);
    assert(entry.relief.gamma === 1.35 && entry.relief.scale === 1.35 && Number.isFinite(entry.relief.minMeters) && Number.isFinite(entry.relief.maxMeters), `${regionId}: invalid relief metadata.`);
    assert(entry.albedoFidelity && Number.isFinite(entry.albedoFidelity.meanDeltaE) && Number.isFinite(entry.albedoFidelity.p90DeltaE)
      && Number.isFinite(entry.albedoFidelity.meanHueDifference) && Number.isFinite(entry.albedoFidelity.darkPixelRatio), `${regionId}: albedo fidelity report is incomplete.`);
    assert(entry.albedoFidelity.meanDeltaE < 4 && entry.albedoFidelity.p90DeltaE < 8 && entry.albedoFidelity.meanHueDifference < 3,
      `${regionId}: albedo fidelity failed (ΔE ${entry.albedoFidelity.meanDeltaE.toFixed(2)} mean / ${entry.albedoFidelity.p90DeltaE.toFixed(2)} p90; hue ${entry.albedoFidelity.meanHueDifference.toFixed(2)}°).`);
    assert(Array.isArray(entry.sourceTiles), `${regionId}: source tile metadata must be an array.`);

    const fileKeys = entry.textures.rivers ? [...REQUIRED_REGION_FILES, 'rivers'] : REQUIRED_REGION_FILES;
    const orderedFiles = fileKeys.map((key) => {
      const path = entry.textures[key];
      assert(typeof path === 'string' && path.length > 0, `${regionId}: missing ${key} path.`);
      const absolutePath = resolve(root, path);
      assert(isInside(root, absolutePath), `${regionId}: asset path escapes the asset root.`);
      return { key, path, absolutePath };
    });
    const hash = createHash('sha256');
    let regionBytes = 0;
    for (const file of orderedFiles) {
      const data = await readFile(file.absolutePath);
      regionBytes += data.length;
      hash.update(file.key === 'albedo' ? 'albedo.png' : `${file.key}.png`);
      hash.update('\0');
      hash.update(data);
      const image = PNG.sync.read(data);
      const expectedSize = file.key === 'ao' ? entry.aoTextureSize : file.key === 'rivers' ? entry.riverTextureSize : entry.textureSize;
      assert(image.width === expectedSize.width && image.height === expectedSize.height,
        `${regionId}: ${file.key} image is ${image.width}x${image.height}; expected ${expectedSize.width}x${expectedSize.height}.`);
      if (file.key === 'height') {
        for (let pixel = 0; pixel < image.width * image.height; pixel += Math.max(1, Math.floor(image.width * image.height / 4096))) {
          assert(image.data[pixel * 4 + 3] === 255, `${regionId}: packed height alpha must be opaque.`);
        }
      }
    }
    const checksum = hash.digest('hex');
    assert(regionBytes === entry.bytes, `${regionId}: manifest says ${entry.bytes} bytes but files total ${regionBytes}.`);
    assert(checksum === entry.checksum, `${regionId}: SHA-256 checksum does not match the manifest.`);
    assert(regionBytes <= REGION_CAP, `${regionId}: ${regionBytes} bytes exceeds the 7 MiB region cap.`);
    const gpuBytes = expectedGpuBytes(entry);
    assert(gpuBytes <= GPU_CAP, `${regionId}: estimated GPU use ${(gpuBytes / 1024 / 1024).toFixed(2)} MiB exceeds the 32 MiB cap.`);
    gpuByRegion[regionId] = gpuBytes;
    gpuTargetMetByRegion[regionId] = gpuBytes <= GPU_TARGET;
    totalBytes += regionBytes;
    report.push({ id: regionId, bytes: regionBytes, checksum, gpuBytes, tileCount: entry.sourceTiles.length });
  }
  assert(totalBytes <= TOTAL_CAP, `Total region assets ${(totalBytes / 1024 / 1024).toFixed(2)} MiB exceeds the 36 MiB cap.`);
  const result = { manifest, regions: expectedRegionIds.slice(), totalBytes, gpuByRegion, gpuTargetMetByRegion, report };
  console.log(`Region asset verification passed: ${report.length} region(s), ${(totalBytes / 1024 / 1024).toFixed(2)} MiB total.`);
  for (const item of report) {
    const gpuStatus = item.gpuBytes <= GPU_TARGET ? 'target met' : 'target exceeded; cap met';
    console.log(`[PASS] ${item.id}: ${(item.bytes / 1024 / 1024).toFixed(2)} MiB · ${(item.gpuBytes / 1024 / 1024).toFixed(2)} MiB GPU estimate (${gpuStatus}) · ${item.tileCount} tiles`);
  }
  return result;
}

async function main() {
  await verifyRegionAssets();
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

import { readFile } from 'node:fs/promises';
import { verifyRegionCoverage, verifyTurkeyMap } from '../src/map/geo-core.mjs';

const data = JSON.parse(await readFile(new URL('../src/data/geo/turkey.geo.json', import.meta.url), 'utf8'));
const result = verifyTurkeyMap(data);
const regions = JSON.parse(await readFile(new URL('../src/data/geo/regions.geo.json', import.meta.url), 'utf8'));
const regionResult = verifyRegionCoverage(regions, data);
console.log(`IoU: ${(result.iou * 100).toFixed(3)}% (target 97%)`);
console.log(`Douglas–Peucker tolerance: ${result.epsilon}; vertices: ${result.vertices}`);
console.log(`Coastline length ratio: ${(result.coastlineRatio * 100).toFixed(2)}%; bounding-box aspect deviation: ${(result.bboxAspectDeviation * 100).toFixed(2)}%`);
console.log(`Reference-city misses: ${result.outsideReferenceCities.length ? result.outsideReferenceCities.join(', ') : 'none'}`);
console.log(`Region coverage IoU: ${(regionResult.iou * 100).toFixed(3)}% (target 98%)`);
console.log(`Region overlap: ${(regionResult.overlapRatio * 100).toFixed(3)}% (target ≤0.1%)`);
if (result.iou < 0.97 || result.outsideReferenceCities.length || regionResult.iou < 0.98 || regionResult.overlapRatio > 0.001 || regionResult.regionCount !== 7) process.exitCode = 1;

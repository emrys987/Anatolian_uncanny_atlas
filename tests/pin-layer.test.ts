import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getAnchorScreenPoint } from '../src/map/pin-projection';
import { getP95FrameTimeMs, shouldLowerTerrainDpr } from '../src/map/terrain-performance';
import { isTerrainDebugEnabled } from '../src/map/terrain-debug';

describe('terrain pin projection and performance policy', () => {
  it('maps projected anchors to the overlay viewport and hides points behind the camera', () => {
    expect(getAnchorScreenPoint(0, 0, 0, 800, 600)).toEqual({ x: 400, y: 300, visible: true });
    expect(getAnchorScreenPoint(-1, 1, 1.1, 800, 600)).toEqual({ x: 0, y: 0, visible: false });
  });

  it('reports the 95th percentile from a fixed frame-time histogram', () => {
    const buckets = new Uint16Array(100);
    buckets[16] = 95;
    buckets[21] = 5;
    expect(getP95FrameTimeMs(buckets, 100)).toBe(16);
  });

  it('lowers the pixel ratio only after sustained slow frames and enables debug by query', () => {
    expect(shouldLowerTerrainDpr(1.5, 999)).toBe(false);
    expect(shouldLowerTerrainDpr(1.5, 1000)).toBe(true);
    expect(shouldLowerTerrainDpr(1, 5000)).toBe(false);
    expect(isTerrainDebugEnabled('?debug=terrain')).toBe(true);
    expect(isTerrainDebugEnabled('?other=terrain')).toBe(false);
  });

  it('uses one projected DOM layer instead of per-marker drei Html objects or line components', () => {
    const atlasMap = readFileSync(resolve(process.cwd(), 'src/components/AtlasMap.tsx'), 'utf8');
    expect(atlasMap).toContain('function PinLayer');
    expect(atlasMap).not.toMatch(/import\s*\{[^}]*\bHtml\b/);
    expect(atlasMap).not.toContain('TerrainHtmlAnchor');
    expect(atlasMap).not.toContain('TerrainFanoutLeader');
    expect(atlasMap).not.toMatch(/<Line\b/);
    expect(atlasMap).toContain('frameloop="demand"');
    expect(atlasMap).toContain('dpr={[1, TERRAIN_MAX_DPR]}');
    expect(atlasMap).toContain('function PinLayer');
    const pinLayer = atlasMap.slice(atlasMap.indexOf('function PinLayer'), atlasMap.indexOf('function ReliefMap'));
    const frameLoop = pinLayer.slice(pinLayer.indexOf('useFrame'), pinLayer.indexOf('return <>'));
    expect(frameLoop).not.toContain('heightAtGeo');
    expect(frameLoop).not.toContain('new THREE.Vector3');
    expect(frameLoop).not.toContain('setState');
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const atlasMap = readFileSync(resolve(process.cwd(), 'src/components/AtlasMap.tsx'), 'utf8');

describe('terrain anchor overlay', () => {
  it('does not use a React DOM portal from inside the R3F tree', () => {
    expect(atlasMap).not.toContain('createPortal');
  });

  it('renders anchor elements in the DOM overlay sibling before Canvas', () => {
    const componentStart = atlasMap.indexOf('export function AtlasMap(props: AtlasMapProps)');
    const componentSource = atlasMap.slice(componentStart);
    const overlayStart = componentSource.indexOf('<div ref={overlayTarget} className="map-html-target"');
    const canvasStart = componentSource.indexOf('<Canvas', overlayStart);
    const overlaySource = componentSource.slice(overlayStart, canvasStart);

    expect(componentStart).toBeGreaterThanOrEqual(0);
    expect(overlayStart).toBeGreaterThanOrEqual(0);
    expect(canvasStart).toBeGreaterThan(overlayStart);
    expect(overlaySource).toMatch(/(?:anchors|mapAnchors)\.map\(/u);
    expect(overlaySource).toContain('data-terrain-anchor');
    expect(atlasMap).toContain('Map<string, HTMLDivElement>');
  });
});

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/components/AtlasMap', () => ({ AtlasMap: () => <div data-testid="atlas-map" /> }));

import App from '../src/App';
import { MapProvider } from '../src/context/MapReducer';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('full-screen atlas layout', () => {
  it('renders only the map and minimal HUD controls', async () => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(<MapProvider><App /></MapProvider>));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 0)));

    expect(host.querySelector('[data-testid="atlas-map"]')).not.toBeNull();
    for (const selector of ['.filter-rail', '.archive-rail', '.journal-trigger', '.journal-panel', '.bottom-bar', '.map-legend', '.map-footline', '.topbar-meta']) {
      expect(host.querySelector(selector), selector).toBeNull();
    }
    expect(host.textContent).toContain('Tekinsiz Harita');
    expect(host.querySelector('.map-compass')).not.toBeNull();
    expect(host.querySelector('.map-coordinate')).not.toBeNull();
  });
});

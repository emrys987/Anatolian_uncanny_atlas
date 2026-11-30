import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtlasMapFallback, WebGLErrorBoundary } from '../src/components/AtlasMap';
import { folkloreData } from '../src/data/folkloreData';
import type { MapPin } from '../src/types/map-pin';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.restoreAllMocks();
});

describe('map rendering fallback', () => {
  it('keeps the atlas message and accessible archive available when the scene fails', () => {
    function BrokenScene(): never { throw new Error('WebGL unavailable'); }
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReady = vi.fn();
    const onMapUnavailable = vi.fn();
    const onSelectRegion = vi.fn();
    const onSelectPin = vi.fn((_pin: MapPin) => undefined);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(createElement('main', null,
      createElement(WebGLErrorBoundary, {
        fallback: createElement(AtlasMapFallback, { records: folkloreData, activeRegion: null, onSelectRegion, onSelectPin, onReady, onMapUnavailable }),
      }, createElement(BrokenScene)),
      createElement('p', null, 'Kayıt listesi kullanıma açık.'),
    )));

    expect(host.textContent).toContain('3D harita görünümü kullanılamıyor');
    expect(host.textContent).toContain('Kayıt listesi kullanıma açık.');
    expect(onReady).toHaveBeenCalledOnce();
    expect(onMapUnavailable).toHaveBeenCalledOnce();
    act(() => host.querySelector<HTMLButtonElement>('.map-fallback__item')?.click());
    expect(onSelectRegion).toHaveBeenCalledOnce();
  });

  it('keeps entity stories reachable from the fallback region list', () => {
    const onSelectPin = vi.fn((_pin: MapPin) => undefined);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(createElement(AtlasMapFallback, {
      records: folkloreData,
      activeRegion: 'guneydogu-anadolu',
      onSelectRegion: vi.fn(),
      onSelectPin,
      onReady: vi.fn(),
    })));

    expect(host.querySelectorAll('.map-fallback__item').length).toBeGreaterThan(0);
    act(() => host.querySelector<HTMLButtonElement>('.map-fallback__item')?.click());
    expect(onSelectPin).toHaveBeenCalledOnce();
  });

  it('shows a pin location without adding a story-count label', () => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(createElement(AtlasMapFallback, {
      records: folkloreData,
      activeRegion: 'marmara-trakya',
      onSelectRegion: vi.fn(),
      onSelectPin: vi.fn((_pin: MapPin) => undefined),
      onReady: vi.fn(),
    })));

    expect(host.querySelector('.map-fallback__item')?.textContent).toContain('Edirne');
    expect(host.textContent).not.toContain('ayrı hikâye');
  });
});

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebGLErrorBoundary } from '../src/components/AtlasMap';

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
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(createElement('main', null,
      createElement(WebGLErrorBoundary, null, createElement(BrokenScene)),
      createElement('p', null, 'Kayıt listesi kullanıma açık.'),
    )));

    expect(host.textContent).toContain('Harita görünümü açılamadı');
    expect(host.textContent).toContain('Kayıt listesi kullanıma açık.');
  });
});

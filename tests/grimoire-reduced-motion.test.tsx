import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageTurn, type PageDirection } from '../src/grimoire/components/PageTurn';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const originalMatchMedia = window.matchMedia;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  window.matchMedia = originalMatchMedia;
});

function ReducedMotionReader() {
  const [pageIndex, setPageIndex] = useState(0);
  const pages = [
    createElement('article', null, 'Açılış'),
    createElement('article', null, 'Minyatür'),
    createElement('article', null, 'Devam'),
  ];
  const onTurn = (_direction: PageDirection, nextIndex: number) => {
    setPageIndex(nextIndex);
  };

  return createElement(PageTurn, {
    pageKey: 'reduced-motion-reader',
    pages,
    pageIndex,
    onTurn,
  });
}

function MobileReader() {
  const [pageIndex, setPageIndex] = useState(0);
  const pages = [
    createElement('article', null, 'Açılış'),
    createElement('article', null, 'Minyatür'),
    createElement('article', null, 'Devam'),
  ];
  const onTurn = (_direction: PageDirection, nextIndex: number) => {
    setPageIndex(nextIndex);
  };

  return createElement(PageTurn, {
    pageKey: 'mobile-reader',
    pages,
    pageIndex,
    onTurn,
  });
}

describe('reduced-motion page turning', () => {
  it('turns immediately when the device prefers reduced motion', () => {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(prefers-reduced-motion)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as MediaQueryList);

    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(ReducedMotionReader)));

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());

    expect(host.querySelector('[data-page-slot="left"]')?.textContent).toContain('Minyatür');
    expect(host.querySelector('[data-page-slot="right"]')?.textContent).toContain('Devam');
  });

  it('keeps the three pages sequential on a narrow screen and can turn back', async () => {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(max-width: 680px)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as MediaQueryList);

    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(MobileReader)));

    expect(host.querySelector('[data-page-slot="right"]')?.textContent).toContain('Açılış');

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });
    expect(host.querySelector('[data-page-slot="right"]')?.textContent).toContain('Minyatür');
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });
    expect(host.querySelector('[data-page-slot="right"]')?.textContent).toContain('Devam');
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Önceki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });
    expect(host.querySelector('[data-page-slot="right"]')?.textContent).toContain('Minyatür');
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();
  });
});

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Grimoire } from '../src/components/Grimoire';
import { folkloreData } from '../src/data/folkloreData';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('grimoire layout', () => {
  it('renders the complete narrative and source link inside a modal scrim', async () => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const record = folkloreData[0];
    if (!record) throw new Error('Expected a folklore record fixture');

    act(() => root.render(createElement(Grimoire, {
      record,
      favorite: false,
      onClose: () => undefined,
      onToggleFavorite: () => undefined,
    })));

    expect(host.querySelector('.modal-scrim [role="dialog"]')).toBeTruthy();
    expect(host.textContent).toContain(record.summary);
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((done) => window.setTimeout(done, 450)));
    expect(host.querySelector(`a[href="${record.sources[0]?.url}"]`)).toBeTruthy();
  });

  it('keeps the overlay fixed and long parchment content scrollable', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    const scrim = css.match(/\.modal-scrim\s*\{([^}]+)\}/u)?.[1] ?? '';
    const page = css.match(/\.paper-page\s*\{([^}]+)\}/u)?.[1] ?? '';
    const content = css.match(/\.page-content\s*\{([^}]+)\}/u)?.[1] ?? '';

    expect(scrim).toMatch(/position:\s*fixed/u);
    expect(scrim).toMatch(/inset:\s*0/u);
    expect(scrim).toMatch(/overflow:\s*auto/u);
    expect(page).toMatch(/overflow:\s*auto/u);
    expect(content).not.toMatch(/overflow:\s*hidden/u);
    expect(css).toMatch(/\.source-link[^}]*overflow-wrap:\s*anywhere/u);
    expect(css).toMatch(/\.record-narrative[^}]*white-space:\s*pre-wrap/u);
  });

  it('stretches the page-turn sheet across the book instead of collapsing it', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/grimoire/styles.css'), 'utf8');
    const pageTurn = css.match(/\.page-turn\s*\{([^}]+)\}/u)?.[1] ?? '';

    expect(pageTurn).toMatch(/align-items:\s*stretch/u);
  });
});

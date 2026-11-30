import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LivingArtwork } from '../src/components/LivingArtwork';
import { folkloreData } from '../src/data/folkloreData';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('living artwork drop-in portraits', () => {
  it('loads public WebP portraits when present and falls back to the procedural engraving on error', () => {
    const record = folkloreData[0];
    if (!record) throw new Error('Expected a folklore record fixture');
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    act(() => root.render(createElement(LivingArtwork, { record })));
    const portrait = host.querySelector<HTMLImageElement>('img');
    expect(portrait?.getAttribute('src')).toBe(`/art/${record.id}.webp`);
    expect(portrait?.alt).toBe(record.name);

    act(() => portrait?.dispatchEvent(new Event('error')));
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('svg[role="img"]')).toBeTruthy();

    const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(styles).toMatch(/\.living-art::after[^}]*animation:/u);
    expect(styles).toMatch(/\.living-art \.art-silhouette[^}]*animation:/u);
    expect(styles).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*animation-duration:\s*\.01ms !important/u);
    expect(host.querySelector('.art-aura')).toBeTruthy();
    expect(host.querySelector('.art-orbit')).toBeTruthy();
    expect(host.querySelector('.art-silhouette')).toBeTruthy();
  });
});

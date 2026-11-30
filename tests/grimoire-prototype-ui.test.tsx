import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FolklorRecord, RegionId } from '../src/types/folklore';
import type { MapPin } from '../src/types/map-pin';
import { buildMapPins } from '../src/map/entity-pins';
import { GrimoirePrototypeApp } from '../src/prototype/grimoire/GrimoirePrototypeApp';
import { folkloreData } from '../src/data/folkloreData';

vi.mock('../src/components/AtlasMap', () => ({
  AtlasMap: ({ records, activeRegion, selectedRecordId, onSelectPin, onSelectRegion }: {
    records: readonly FolklorRecord[];
    activeRegion: RegionId | null;
    selectedRecordId: string | null;
    onSelectPin: (pin: MapPin) => void;
    onSelectRegion: (region: RegionId) => void;
  }) => createElement(
    'div',
    { 'data-testid': 'atlas-map', 'data-active-region': activeRegion ?? '', 'data-selected-record-id': selectedRecordId ?? '' },
    (['marmara-trakya', 'ege', 'akdeniz', 'ic-anadolu', 'karadeniz', 'dogu-anadolu', 'guneydogu-anadolu'] as const).map((region) =>
      createElement('button', { className: 'map-crest', key: region, 'data-region-id': region, onClick: () => onSelectRegion(region) }, region),
    ),
    buildMapPins(records).map((pin) => createElement('button', {
      className: 'record-pin',
      key: pin.id,
      'data-map-record-pin': pin.records[0]?.id,
      'data-record-id': pin.id,
      onClick: () => onSelectPin(pin),
    }, pin.name)),
  ),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

async function renderApp() {
  await act(async () => {
    root.render(createElement(GrimoirePrototypeApp));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

describe('map pin grimoire reading flow', () => {
  it('opens a three-page story with an illustrated spread after one page turn', async () => {
    await renderApp();
    const bocukPin = host.querySelector<HTMLButtonElement>('[data-map-record-pin="marmara-trakya-bocuk"]');
    expect(bocukPin).toBeTruthy();

    act(() => bocukPin?.click());

    const dialog = host.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.querySelector('[data-page-slot="right"]')?.textContent).toContain(folkloreData[0]?.name);
    expect(dialog?.querySelector('[data-page-slot="right"]')?.textContent).toContain(folkloreData[0]?.location);
    expect(dialog?.textContent).not.toContain(folkloreData[0]?.summary);

    act(() => dialog?.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 1200)));

    const secondStory = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk-karisi-bocuk-cadisi');
    const updatedDialog = host.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    expect(updatedDialog?.querySelector('[data-page-slot="left"] .book-page--illustration')).toBeTruthy();
    expect(updatedDialog?.querySelector('[data-page-slot="right"] .book-page--continuation')).toBeTruthy();
    expect(updatedDialog?.querySelector('[data-page-slot="right"]')?.textContent).not.toContain(secondStory?.name);
    expect(updatedDialog?.textContent).not.toContain(secondStory?.summary);
  });

  it('keeps long source assessment and link text off the temporary page', async () => {
    await renderApp();
    act(() => host.querySelector<HTMLButtonElement>('[data-map-record-pin="marmara-trakya-bocuk"]')?.click());
    const dialog = host.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');

    expect(dialog?.querySelector('.parchment-info-trigger')).toBeNull();
    expect(dialog?.querySelector('a[href]')).toBeNull();
    expect(dialog?.textContent).not.toContain(folkloreData[0]?.confidenceRaw);
  });

  it('renders the map without a separate region or element list', async () => {
    await renderApp();
    expect(host.querySelector('[data-testid="atlas-map"]')).toBeTruthy();
    expect(host.querySelector('.region-tray')).toBeNull();
    expect(host.querySelector('.element-pin-list')).toBeNull();
  });

  it('can return from a focused region and restores focus to its crest', async () => {
    await renderApp();
    const region = host.querySelector<HTMLButtonElement>('[data-region-id="dogu-anadolu"]');
    act(() => { region?.focus(); region?.click(); });
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));
    expect(host.querySelector('[data-testid="atlas-map"]')?.getAttribute('data-active-region')).toBe('dogu-anadolu');
    expect(document.activeElement).toBe(host.querySelector('[data-map-record-pin]'));

    act(() => host.querySelector<HTMLButtonElement>('.overview-button')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));
    expect(host.querySelector('[data-testid="atlas-map"]')?.getAttribute('data-active-region')).toBe('');
    expect(document.activeElement).toBe(host.querySelector('[data-region-id="dogu-anadolu"]'));
  });

  it('closes on Escape and restores focus to the map pin that opened the story', async () => {
    await renderApp();
    const pin = host.querySelector<HTMLButtonElement>('[data-map-record-pin="marmara-trakya-bocuk"]');
    act(() => { pin?.focus(); pin?.click(); });

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 350)));

    expect(host.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(document.activeElement).toBe(pin);
  });

  it('keeps regional variants as separate map records without a comparison page', async () => {
    await renderApp();
    const firstVariant = folkloreData.find((record) => record.variantOf === 'alkarisi-regional');
    const linkedVariant = folkloreData.find((record) => record.variantOf === firstVariant?.variantOf && record.id !== firstVariant.id);
    if (!firstVariant || !linkedVariant) throw new Error('Expected linked alkarısı records.');

    const firstPin = host.querySelector<HTMLButtonElement>(`[data-map-record-pin="${firstVariant.id}"]`);
    const linkedPin = host.querySelector<HTMLButtonElement>(`[data-map-record-pin="${linkedVariant.id}"]`);
    expect(firstPin).toBeTruthy();
    expect(linkedPin).toBeTruthy();
    act(() => firstPin?.click());
    expect(host.querySelector('.book-page__header h2')?.textContent).toBe(firstVariant.name);
    expect(host.querySelector('.parchment-page--variant-comparison')).toBeNull();
    expect(host.textContent).not.toContain('Karşılaştırmalı izler');

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Okumayı kapat"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 350)));
    act(() => linkedPin?.click());
    expect(host.querySelector('.book-page__header h2')?.textContent).toBe(linkedVariant.name);
  });
});

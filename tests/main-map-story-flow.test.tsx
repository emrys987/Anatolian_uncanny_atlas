import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FolklorRecord, RegionId } from '../src/types/folklore';
import type { MapPin } from '../src/types/map-pin';
import { buildMapPins } from '../src/map/entity-pins';

vi.mock('../src/components/AtlasMap', () => ({
  AtlasMap: ({ records, activeRegion, selectedRecordId, onSelectRegion, onSelectPin, onReady }: {
    records: readonly FolklorRecord[];
    activeRegion: RegionId | null;
    selectedRecordId: string | null;
    onSelectRegion: (region: RegionId) => void;
    onSelectPin: (pin: MapPin) => void;
    onReady?: () => void;
  }) => {
    useEffect(() => onReady?.(), [onReady]);
    const regionIds: readonly RegionId[] = [
      'marmara-trakya', 'ege', 'akdeniz', 'ic-anadolu', 'karadeniz', 'dogu-anadolu', 'guneydogu-anadolu',
    ];
    const pins = buildMapPins(records).filter((pin) => pin.region === activeRegion);
    const andikPin = pins.find((pin) => pin.id === 'ege-andik');
    const secondEgePin = pins.find((pin) => pin.id !== 'ege-andik');
    const mixedPin: MapPin | undefined = andikPin && secondEgePin
      ? { ...andikPin, id: 'mixed-ege-pin', name: 'Birden fazla öge', records: [...andikPin.records, ...secondEgePin.records] }
      : undefined;
    const firstEgeRecord = records.find((record) => record.region === 'ege');
    const unmatchedPin: MapPin | undefined = firstEgeRecord
      ? { id: 'unmatched-pin', region: firstEgeRecord.region, name: 'Eşleşmeyen pin', kind: 'character', anchor: firstEgeRecord.geo, records: [{ ...firstEgeRecord, id: 'unmapped-record' }] }
      : undefined;

    return createElement(
      'div',
      { 'data-testid': 'main-atlas', 'data-active-region': activeRegion ?? '', 'data-selected-record-id': selectedRecordId ?? '', 'data-record-count': String(records.length), 'data-map-pin-count': String(buildMapPins(records).length) },
      ...regionIds.map((region) => createElement('button', {
        className: 'map-crest',
        key: region,
        'data-region-id': region,
        'data-testid': region === 'dogu-anadolu' ? 'region-land' : undefined,
        onClick: () => onSelectRegion(region),
      }, region)),
      ...pins.map((pin, index) => createElement('button', {
        className: 'record-pin',
        key: pin.id,
        'data-record-id': pin.id,
        'data-map-record-pin': pin.records[0]?.id,
        'data-testid': index === 0 ? 'first-entity-pin' : undefined,
        onClick: () => onSelectPin(pin),
      }, pin.name)),
      ...(mixedPin ? [createElement('button', { key: mixedPin.id, 'data-testid': 'mixed-pin', onClick: () => onSelectPin(mixedPin) }, mixedPin.name)] : []),
      ...(unmatchedPin ? [createElement('button', { key: unmatchedPin.id, 'data-testid': 'unmatched-pin', onClick: () => onSelectPin(unmatchedPin) }, unmatchedPin.name)] : []),
    );
  },
}));

import App from '../src/App';
import { MapProvider } from '../src/context/MapReducer';
import { folkloreData } from '../src/data/folkloreData';
import { activeFolkloreData } from '../src/data/activeFolkloreData';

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
    root.render(createElement(MapProvider, null, createElement(App)));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
  const startButton = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
    .find((button) => button.textContent?.includes('Keşfe Başla'));
  if (startButton) {
    act(() => startButton.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 550)));
  }
}

describe('main map story flow', () => {
  it('uses the original branch selected records and restores all 40 of their map pins', async () => {
    await renderApp();

    const atlas = host.querySelector<HTMLElement>('[data-testid="main-atlas"]');
    expect(atlas?.getAttribute('data-record-count')).toBe('41');
    expect(atlas?.getAttribute('data-map-pin-count')).toBe('40');
  });

  it('focuses a region from its land surface without opening a story', async () => {
    await renderApp();

    const regionPin = host.querySelector<HTMLButtonElement>('[data-testid="region-land"]');
    act(() => { regionPin?.focus(); regionPin?.click(); });
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));

    expect(host.querySelector('[data-testid="main-atlas"]')?.getAttribute('data-active-region')).toBe('dogu-anadolu');
    expect(host.querySelector('.grimoire-stage')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('[data-testid="first-entity-pin"]'));

    act(() => host.querySelector<HTMLButtonElement>('.overview-button')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 30)));

    expect(document.activeElement).toBe(host.querySelector('[data-testid="region-land"]'));
  });

  it('opens a pin preview, turns through its book pages, and restores map focus after Escape', async () => {
    await renderApp();
    act(() => host.querySelector<HTMLButtonElement>('[data-region-id="marmara-trakya"]')?.click());
    const pin = host.querySelector<HTMLButtonElement>('[data-map-record-pin="marmara-trakya-bocuk"]');
    expect(pin).toBeTruthy();

    act(() => { pin?.focus(); pin?.click(); });

    const preview = host.querySelector<HTMLElement>('.pin-preview');
    expect(preview?.textContent).toContain('Bocuk');
    expect(preview?.textContent).toContain('Çamlıca, Keşan, Edirne');
    expect(preview?.querySelector('.pin-preview__story-count')).toBeNull();
    expect(host.querySelector('.grimoire-stage')).toBeNull();

    act(() => preview?.querySelector<HTMLButtonElement>('.pin-preview__continue')?.click());

    const stage = host.querySelector<HTMLElement>('.grimoire-stage');
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    expect(stage?.querySelector('[data-page-slot="right"]')?.textContent).toContain(firstRecord?.name);
    expect(stage?.textContent).not.toContain(firstRecord?.summary);
    expect(stage?.querySelector('.parchment-info-trigger')).toBeNull();

    act(() => stage?.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 1200)));
    const secondStory = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk-karisi-bocuk-cadisi');
    const updatedStage = host.querySelector<HTMLElement>('.grimoire-stage');
    expect(updatedStage?.querySelector('[data-page-slot="left"] .book-page--illustration')).toBeTruthy();
    expect(updatedStage?.querySelector('[data-page-slot="right"] .book-page--continuation')?.textContent).toContain('Herkes bir lokma yer');
    expect(updatedStage?.querySelector('[data-page-slot="right"]')?.textContent).not.toContain(secondStory?.name);

    act(() => updatedStage?.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 1200)));
    expect(host.querySelector('.grimoire-stage')?.textContent).toContain('beyaz çarşaf');

    act(() => updatedStage?.querySelector<HTMLButtonElement>('[data-record-control="next"]')?.click());
    expect(host.querySelector('.book-page--opening h2')?.textContent).toBe(secondStory?.name);

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 350)));

    expect(host.querySelector('.grimoire-stage')).toBeNull();
    expect(document.activeElement).toBe(pin);
  });

  it('opens the selected entity preview without merging other pins from the same location', async () => {
    await renderApp();
    act(() => host.querySelector<HTMLButtonElement>('[data-region-id="ege"]')?.click());
    act(() => host.querySelector<HTMLButtonElement>('[data-map-record-pin="ege-andik"]')?.click());

    expect(host.querySelector('[role="dialog"][aria-label="Bu konumdaki anlatı grupları"]')).toBeNull();
    expect(host.querySelector('.pin-preview')?.textContent).toContain('Andık');
    expect(host.querySelector('.grimoire-stage')).toBeNull();
  });

  it('opens regional variant records independently without a comparison page', async () => {
    await renderApp();
    const firstVariant = activeFolkloreData.find((record) => record.variantOf === 'alkarisi-regional');
    const linkedVariant = activeFolkloreData.find((record) => record.variantOf === firstVariant?.variantOf && record.id !== firstVariant.id);
    if (!firstVariant || !linkedVariant) throw new Error('Expected linked alkarısı records.');

    act(() => host.querySelector<HTMLButtonElement>(`[data-region-id="${firstVariant.region}"]`)?.click());
    act(() => host.querySelector<HTMLButtonElement>(`[data-map-record-pin="${firstVariant.id}"]`)?.click());
    act(() => host.querySelector<HTMLButtonElement>('.pin-preview__continue')?.click());
    expect(host.querySelector('.book-page__header h2')?.textContent).toBe(firstVariant.name);
    expect(host.querySelector('.grimoire-stage')?.textContent).not.toContain('Karşılaştırmalı izler');

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Okumayı kapat"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 350)));
    expect(host.querySelector('.grimoire-stage')).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>('.overview-button')?.click());
    act(() => host.querySelector<HTMLButtonElement>(`[data-region-id="${linkedVariant.region}"]`)?.click());
    act(() => host.querySelector<HTMLButtonElement>(`[data-map-record-pin="${linkedVariant.id}"]`)?.click());
    act(() => host.querySelector<HTMLButtonElement>('.pin-preview__continue')?.click());
    expect(host.querySelector('.book-page__header h2')?.textContent).toBe(linkedVariant.name);
  });

  it('offers a choice when a map pin resolves to multiple independent elements', async () => {
    await renderApp();
    act(() => host.querySelector<HTMLButtonElement>('[data-region-id="ege"]')?.click());
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="mixed-pin"]')?.click());

    const chooser = host.querySelector<HTMLElement>('[role="dialog"][aria-label="Bu konumdaki anlatı grupları"]');
    expect(chooser).toBeTruthy();
    expect(chooser?.textContent).toContain('Andık');

    act(() => chooser?.querySelector<HTMLButtonElement>('[data-element-group="ege-andik"]')?.click());
    expect(host.querySelector('.pin-preview')?.textContent).toContain('Andık');
    expect(host.querySelector('.grimoire-stage')).toBeNull();
  });

  it('does not open a blank reader for an unmatched map record', async () => {
    await renderApp();
    act(() => host.querySelector<HTMLButtonElement>('[data-region-id="ege"]')?.click());
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="unmatched-pin"]')?.click());

    expect(host.querySelector('.pin-preview')).toBeNull();
    expect(host.querySelector('.grimoire-stage')).toBeNull();
    expect(host.querySelector('[data-testid="main-atlas"]')?.getAttribute('data-active-region')).toBe('ege');
  });
});

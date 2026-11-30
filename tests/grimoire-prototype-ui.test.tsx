import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GrimoirePrototypeApp } from '../src/prototype/grimoire/GrimoirePrototypeApp';
import { folkloreData } from '../src/data/folkloreData';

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

describe('isolated grimoire reading flow', () => {
  it('opens Bocuk as a full-screen story and advances to its next distinct record', async () => {
    act(() => root.render(createElement(GrimoirePrototypeApp)));
    const bocukPin = host.querySelector<HTMLButtonElement>('[data-element-pin="bocuk-camlica"]');
    expect(bocukPin).toBeTruthy();

    act(() => bocukPin?.click());

    const dialog = host.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.textContent).toContain(folkloreData[0]?.summary);
    expect(dialog?.textContent).toContain('Bocuk · hikâye 1 / 2');

    act(() => dialog?.querySelector<HTMLButtonElement>('[aria-label="Sonraki hikâye"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 650)));

    const secondStory = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk-karisi-bocuk-cadisi');
    expect(dialog?.textContent).toContain(secondStory?.name);
    expect(dialog?.textContent).toContain(secondStory?.summary);
    expect(dialog?.textContent).toContain('Bocuk · hikâye 2 / 2');
  });

  it('closes on Escape and restores focus to the pin that opened the story', async () => {
    act(() => root.render(createElement(GrimoirePrototypeApp)));
    const pin = host.querySelector<HTMLButtonElement>('[data-element-pin="bocuk-camlica"]');
    act(() => pin?.click());

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 350)));

    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(pin);
  });

  it('exposes all seven region controls and opens records from the selected region', () => {
    act(() => root.render(createElement(GrimoirePrototypeApp)));
    expect(host.querySelectorAll('[data-region-id]')).toHaveLength(7);

    act(() => host.querySelector<HTMLButtonElement>('[data-region-id="ege"]')?.click());
    expect(host.querySelector('[data-element-pin="markut-usak"]')?.textContent).toContain('2 hikâye');
  });
});

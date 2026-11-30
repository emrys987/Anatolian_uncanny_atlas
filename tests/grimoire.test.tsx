import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Grimoire } from '../src/components/Grimoire';
import { folkloreData } from '../src/data/folkloreData';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function renderGrimoire() {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(createElement(Grimoire, {
    record: folkloreData[0],
    favorite: false,
    onClose: () => undefined,
    onToggleFavorite: () => undefined,
  })));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('grimoire controls', () => {
  it('turns pages with the keyboard and closes with Escape', async () => {
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(Grimoire, {
      record: folkloreData[0], favorite: false, onClose, onToggleFavorite: () => undefined,
    })));

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 700));
    });
    expect(host.querySelector('[data-page="1"]')).toBeTruthy();
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('has a working close control and visible source links', async () => {
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(Grimoire, {
      record: folkloreData[0], favorite: false, onClose, onToggleFavorite: () => undefined,
    })));

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 700)));
    expect(host.querySelector(`a[href="${folkloreData[0].sources[0].url}"]`)).toBeTruthy();
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Kapat"]')?.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('adds a third comparison page for linked regional variants and navigates to a selected record', async () => {
    const record = folkloreData.find((candidate) => candidate.variantOf && folkloreData.some((other) => other.id !== candidate.id && other.variantOf === candidate.variantOf));
    expect(record).toBeTruthy();
    const related = folkloreData.find((candidate) => candidate.id !== record?.id && candidate.variantOf === record?.variantOf);
    expect(related).toBeTruthy();
    const onSelectRecord = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(Grimoire, {
      record: record!, records: folkloreData, favorite: false, onClose: () => undefined,
      onToggleFavorite: () => undefined, onSelectRecord,
    })));

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 600)));
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 600)));

    expect(host.querySelector('[data-page="2"]')).toBeTruthy();
    expect(host.querySelector('.page-indicator')?.textContent).toContain('3');
    act(() => host.querySelector<HTMLButtonElement>(`[data-variant-id="${related!.id}"]`)?.click());
    expect(onSelectRecord).toHaveBeenCalledWith(related);
  });

  it('turns motif labels into toggle buttons that select and clear the map filter', async () => {
    const record = folkloreData[0]!;
    const motif = record.motifs[0]!;
    const onSelectMotif = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(Grimoire, {
      record, records: folkloreData, favorite: false, motifFilter: null, onSelectMotif,
      onClose: () => undefined, onToggleFavorite: () => undefined,
    })));
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 600));
    });

    const motifButton = host.querySelector<HTMLButtonElement>('[data-motif-button]');
    expect(motifButton?.textContent).toBe(motif);
    act(() => motifButton?.click());
    motifButton?.focus();
    act(() => root.render(createElement(Grimoire, {
      record, records: folkloreData, favorite: false, motifFilter: motif, onSelectMotif,
      onClose: () => undefined, onToggleFavorite: () => undefined,
    })));
    expect(document.activeElement).toBe(motifButton);
    act(() => motifButton?.click());
    expect(onSelectMotif.mock.calls).toEqual([[motif], [null]]);
  });
});

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrimoireStage } from '../src/grimoire/components/GrimoireStage';
import { PageTurn } from '../src/grimoire/components/PageTurn';
import { buildElementGroups } from '../src/grimoire/elementGroups';
import { folkloreData } from '../src/data/folkloreData';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

function mountStage(group: ReturnType<typeof buildElementGroups>[number], onClose = vi.fn(), onStoryChange = vi.fn()) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(createElement(GrimoireStage, { group, onClose, onStoryChange })));
  return { onClose, onStoryChange };
}

describe('active grimoire stage', () => {
  it('opens the source-grounded story on the right page without exposing the academic summary', () => {
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    if (!firstRecord) throw new Error('Expected the Bocuk record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories[0]?.record.id === firstRecord.id);
    if (!group) throw new Error('Expected the Bocuk story group.');

    mountStage(group);

    const dialog = host.querySelector<HTMLElement>('.grimoire-stage');
    const leftPage = host.querySelector<HTMLElement>('[data-page-slot="left"]');
    const rightPage = host.querySelector<HTMLElement>('[data-page-slot="right"]');
    expect(dialog).toBeTruthy();
    expect(leftPage?.getAttribute('data-page-empty')).toBe('true');
    expect(rightPage?.querySelector('.book-page--opening h2')?.textContent).toBe(firstRecord.name);
    expect(rightPage?.textContent).toContain(firstRecord.location);
    expect(rightPage?.textContent).toContain('6 Ocak');
    expect(dialog?.textContent).not.toContain(firstRecord.summary);
    expect(dialog?.querySelector('.open-book-turn__accessible-current')?.textContent).not.toContain('Başka bir anlatıda kabağı');
    expect(dialog?.querySelector('.book-archive-sheet')).toBeNull();
  });

  it('turns the opening leaf to a reserved left page and right-page continuation', async () => {
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    if (!firstRecord) throw new Error('Expected the Bocuk record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories[0]?.record.id === firstRecord.id);
    if (!group) throw new Error('Expected the Bocuk story group.');
    mountStage(group);

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    const turningLeaf = host.querySelector<HTMLElement>('.open-book-turn__leaf');
    expect(turningLeaf?.getAttribute('data-turn-phase')).toBe('turning');
    expect(host.querySelector('.open-book-turn__accessible-current')?.textContent).toContain('6 Ocak');

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });

    const leftPage = host.querySelector<HTMLElement>('[data-page-slot="left"]');
    const rightPage = host.querySelector<HTMLElement>('[data-page-slot="right"]');
    expect(leftPage?.querySelector('.book-page--illustration')).toBeTruthy();
    expect(leftPage?.querySelector('[data-art-slot="reserved"]')).toBeTruthy();
    expect(leftPage?.querySelector('[role="img"]')).toBeNull();
    expect(rightPage?.querySelector('.book-page--continuation')).toBeTruthy();
    expect(rightPage?.querySelector('.book-page__continuation-title')).toBeNull();
    expect(rightPage?.textContent).toContain('Herkes bir lokma yer');
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });
    expect(host.querySelector('[data-page-slot="left"]')?.textContent).toContain('beyaz çarşaf');
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();
  });

  it('keeps the same record selected while the reader turns its pages', async () => {
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    if (!firstRecord) throw new Error('Expected the Bocuk record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories[0]?.record.id === firstRecord.id);
    if (!group) throw new Error('Expected the Bocuk story group.');
    const { onStoryChange } = mountStage(group);

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });

    expect(onStoryChange).toHaveBeenCalledOnce();
    expect(onStoryChange).toHaveBeenLastCalledWith(firstRecord);
    expect(host.querySelector('[data-page-slot="left"]')?.textContent).not.toContain('Bocuk karısı');
  });

  it('turns back to the opening page without leaving a flip layer over the text', async () => {
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    if (!firstRecord) throw new Error('Expected the Bocuk record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories[0]?.record.id === firstRecord.id);
    if (!group) throw new Error('Expected the Bocuk story group.');
    mountStage(group);

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Önceki sayfa"]')?.click();
      await new Promise((resolve) => window.setTimeout(resolve, 1250));
    });

    expect(host.querySelector('[data-page-slot="left"]')?.getAttribute('data-page-empty')).toBe('true');
    expect(host.querySelector('[data-page-slot="right"] .book-page--opening h2')?.textContent).toBe(firstRecord.name);
    expect(host.querySelector('.open-book-turn__leaf')).toBeNull();
  });

  it('keeps pin records distinct and lets the reader select the next record explicitly', async () => {
    const firstRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    const secondRecord = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk-karisi-bocuk-cadisi');
    if (!firstRecord || !secondRecord) throw new Error('Expected both Bocuk records.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories[0]?.record.id === firstRecord.id);
    if (!group) throw new Error('Expected the Bocuk story group.');
    const { onStoryChange } = mountStage(group);

    act(() => host.querySelector<HTMLButtonElement>('[data-record-control="next"]')?.click());

    expect(host.querySelector('.book-page--opening h2')?.textContent).toBe(secondRecord.name);
    expect(host.querySelector('.book-page--opening h2')?.textContent).toBe(secondRecord.name);
    expect(onStoryChange).toHaveBeenLastCalledWith(secondRecord);
    expect(host.textContent).not.toContain(firstRecord.summary);
    expect(host.textContent).not.toContain(secondRecord.summary);
  });

  it('shows confidence notes, motifs, and source links in a separate archive sheet', () => {
    const record = folkloreData.find((candidate) => candidate.id === 'ic-anadolu-enkebit');
    if (!record) throw new Error('Expected the Enkebit record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories.some((story) => story.record.id === record.id));
    if (!group) throw new Error(`Missing entity group for ${record.id}.`);
    mountStage(group);

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Arşiv fişini aç"]')?.click());

    const archive = host.querySelector<HTMLElement>('.book-archive-sheet');
    expect(archive?.textContent).toContain(record.confidenceRaw.replace(/\*\*/gu, ''));
    expect(archive?.textContent).toContain('altın fes');
    expect(archive?.querySelector(`a[href="${record.sources[0]?.url}"]`)).toBeTruthy();
    expect(host.querySelector('.book-page--opening')?.textContent).not.toContain(record.confidenceRaw);
  });

  it('closes the archive sheet before Escape closes the book', () => {
    const record = folkloreData[0];
    if (!record) throw new Error('Expected a folklore record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories.some((story) => story.record.id === record.id));
    if (!group) throw new Error(`Missing entity group for ${record.id}.`);
    const { onClose } = mountStage(group);
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Arşiv fişini aç"]')?.click());

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

    expect(host.querySelector('.book-archive-sheet')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not add comparison pages to regional variants', () => {
    const record = folkloreData.find((candidate) => candidate.variantOf === 'alkarisi-regional');
    if (!record) throw new Error('Expected a linked regional alkarısı record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories.some((story) => story.record.id === record.id));
    if (!group) throw new Error(`Missing entity group for ${record.id}.`);
    mountStage(group);

    expect(host.querySelector('.parchment-page--variant-comparison')).toBeNull();
    expect(host.querySelector('[data-variant-id]')).toBeNull();
    expect(host.textContent).not.toContain('Karşılaştırmalı izler');
  });

  it('ignores a forward arrow at the final page', () => {
    const onTurn = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(PageTurn, {
      pageKey: 'last-page',
      pages: [createElement('p', null, 'Açılış'), createElement('p', null, 'Minyatür'), createElement('p', null, 'Devam')],
      pageIndex: 2,
      onTurn,
    })));

    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Sonraki sayfa"]')?.click());
    expect(onTurn).not.toHaveBeenCalled();
  });

  it('closes the book when Escape is pressed outside the archive sheet', () => {
    const record = folkloreData[0];
    if (!record) throw new Error('Expected a folklore record.');
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.stories.some((story) => story.record.id === record.id));
    if (!group) throw new Error(`Missing entity group for ${record.id}.`);
    const { onClose } = mountStage(group);

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

    expect(onClose).toHaveBeenCalledOnce();
  });
});

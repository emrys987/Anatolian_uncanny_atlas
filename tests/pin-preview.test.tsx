import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PinPreview } from '../src/grimoire/components/PinPreview';
import { buildElementGroups } from '../src/grimoire/elementGroups';
import { folkloreData } from '../src/data/folkloreData';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('pin preview', () => {
  it('shows the record name and full location without story-count labels', () => {
    const group = buildElementGroups(folkloreData).find((candidate) => candidate.elementId === 'bocuk-camlica');
    if (!group) throw new Error('Expected the Bocuk pin group.');
    const record = group.stories[0]?.record;
    if (!record) throw new Error('Expected the first Bocuk record.');

    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(PinPreview, { group, onClose: vi.fn(), onContinue: vi.fn() })));

    expect(host.querySelector('.pin-preview h2')?.textContent).toBe(group.name);
    expect(host.querySelector('.pin-preview__location')?.textContent).toBe(record.location);
    expect(host.querySelector('.pin-preview__story-count')).toBeNull();
    expect(host.textContent).not.toContain('ayrı hikâye');
    expect(host.querySelector<HTMLButtonElement>('.pin-preview__continue')?.textContent).toContain('Kitabı aç');
  });
});

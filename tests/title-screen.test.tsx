import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TitleScreen } from '../src/components/intro/TitleScreen';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.useRealTimers();
});

describe('title screen', () => {
  it('waits for the start button, then reveals the map and completes the fade', () => {
    vi.useFakeTimers();
    const onReveal = vi.fn();
    const onComplete = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(TitleScreen, { ready: true, onReveal, onComplete })));

    expect(host.querySelector('h1')?.textContent).toBe('Anadolu Tekinsiz Hikayeler Haritası');
    const button = host.querySelector<HTMLButtonElement>('button');
    expect(button?.textContent).toBe('Keşfe Başla');
    expect(button?.getAttribute('type')).toBe('button');
    expect(document.activeElement).toBe(button);
    act(() => vi.advanceTimersByTime(2_000));
    expect(onReveal).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();

    act(() => button?.click());
    expect(onReveal).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(500));
    expect(onComplete).toHaveBeenCalledOnce();
  });

  it('keeps the start action disabled until the map is ready', () => {
    const onReveal = vi.fn();
    const onComplete = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(TitleScreen, { ready: false, onReveal, onComplete })));
    const button = host.querySelector<HTMLButtonElement>('button');
    expect(button?.disabled).toBe(true);
    act(() => button?.click());
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('moves keyboard focus to the start action as soon as loading finishes', () => {
    const onReveal = vi.fn();
    const onComplete = vi.fn();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(TitleScreen, { ready: false, onReveal, onComplete })));
    const button = host.querySelector<HTMLButtonElement>('button');

    expect(document.activeElement).not.toBe(button);
    act(() => root.render(createElement(TitleScreen, { ready: true, onReveal, onComplete })));

    expect(document.activeElement).toBe(button);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProceduralAmbience } from '../src/audio/proceduralAmbience';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('procedural ambience', () => {
  it('stays silent until start is called and closes its graph after stop', async () => {
    vi.useFakeTimers();
    const parameter = {
      value: 0,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(),
    };
    const node = () => ({
      type: '', frequency: parameter, gain: parameter, Q: parameter,
      buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn(),
    });
    const fakeContext = {
      currentTime: 0,
      sampleRate: 4,
      destination: {},
      createGain: vi.fn(node),
      createBiquadFilter: vi.fn(node),
      createOscillator: vi.fn(node),
      createBufferSource: vi.fn(node),
      createBuffer: vi.fn((_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })),
      resume: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
    };
    const audioContextConstructor = vi.fn(() => fakeContext);
    vi.stubGlobal('AudioContext', audioContextConstructor);

    const ambience = new ProceduralAmbience();
    expect(audioContextConstructor).not.toHaveBeenCalled();
    await ambience.start();
    expect(audioContextConstructor).toHaveBeenCalledOnce();

    await ambience.stop();
    vi.advanceTimersByTime(700);
    expect(fakeContext.close).toHaveBeenCalledOnce();
  });
});

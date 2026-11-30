import { describe, expect, it } from 'vitest';
import { shouldShowIntro } from '../src/hooks/useIntroState';

describe('title screen state', () => {
  it('shows on every page load, including after a previous visit and with reduced motion', () => {
    expect(shouldShowIntro('', false, false)).toBe(true);
    expect(shouldShowIntro('', true, false)).toBe(true);
    expect(shouldShowIntro('', true, true)).toBe(true);
  });
});

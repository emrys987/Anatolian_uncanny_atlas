import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { buildPins } from '../src/components/AtlasMap';

describe('map pins by focus region', () => {
  it('does not create any pin groups in overview', () => {
    expect(buildPins(folkloreData, null)).toEqual([]);
  });

  it('only creates pins for the selected region', () => {
    const pins = buildPins(folkloreData, 'ege');
    expect(pins.length).toBeGreaterThan(0);
    expect(pins.every((pin) => pin.records.every((record) => record.region === 'ege'))).toBe(true);
  });
});

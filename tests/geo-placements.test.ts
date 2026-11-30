import { describe, expect, it } from 'vitest';
import { resolveGeo } from '../scripts/geo-placements.mjs';

describe('source location placement', () => {
  it('uses a named settlement when the source gives a local place', () => {
    const point = resolveGeo({ region: 'ege', location: 'Uşak, Karahallı ilçesi, Dumanlı Köyü.' });
    expect(point.precision).toBe('place');
    expect(point.label).toContain('Karahallı');
    expect(point.lat).toBeGreaterThan(35);
    expect(point.lng).toBeGreaterThan(25);
  });

  it('uses a clearly regional marker when the source has no local place', () => {
    const point = resolveGeo({ region: 'ic-anadolu', location: 'İç Anadolu’ya atfedilir; il, ilçe ve köy belirtilmez.' });
    expect(point.precision).toBe('region');
    expect(point.label).toContain('Yaklaşık');
  });

  it('keeps named places visible as approximate local anchors when the source covers a wider area', () => {
    const point = resolveGeo({ region: 'karadeniz', location: 'Rize yöresi.' });
    expect(point.precision).toBe('region');
    expect(point.label).toBe('Yaklaşık — Rize çevresi');
    expect(point.lat).toBeCloseTo(41.02083, 4);
    expect(point.lng).toBeCloseTo(40.52361, 4);
  });

  it('centers a wider multi-place field between the named settlements', () => {
    const point = resolveGeo({ region: 'marmara-trakya', location: 'Gelibolu, Eceabat, Şarköy ve çevresi' });
    expect(point.precision).toBe('region');
    expect(point.label).toContain('Yaklaşık');
    expect(point.lat).toBeCloseTo(40.402, 2);
    expect(point.lng).toBeCloseTo(26.715, 2);
  });
});

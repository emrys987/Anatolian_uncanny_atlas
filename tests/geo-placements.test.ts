import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseFolkloreSource } from '../scripts/folklore-source.mjs';
import { resolveGeo } from '../scripts/geo-placements.mjs';
import regionalGeo from '../src/data/geo/regions.geo.json';
import { containsPoint } from '../src/map/geo-core.mjs';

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
    expect(containsPoint(regionalGeo.features.find((feature) => feature.properties.id === 'marmara-trakya'), point.lng, point.lat)).toBe(true);
  });

  it('ignores settlements mentioned only as a comparison outside the record region', () => {
    const ege = resolveGeo({ region: 'ege', location: 'Ege’ye özgü bir yer kaydı tespit edilmedi; Kars anlatılarıyla karşılaştırmalı.' });
    const icAnadolu = resolveGeo({ region: 'ic-anadolu', location: '[1]’de Doğu Anadolu/Caferi Türkleriyle karşılaştırmalı; İç Anadolu için bağımsız saha yeri ileri sürülmemelidir.' });

    expect(ege.label).toContain('Ege');
    expect(ege.label).not.toContain('Kars');
    expect(icAnadolu.label).toContain('İç Anadolu');
    expect(icAnadolu.label).not.toContain('Doğu');
  });

  it('keeps every source location inside its assigned map region', () => {
    const source = readFileSync(resolve(process.cwd(), 'anadolu-korku-hikayeleri-derlemesi.md'), 'utf8');
    const records = parseFolkloreSource(source);

    for (const record of records) {
      const point = resolveGeo(record);
      const feature = regionalGeo.features.find((candidate) => candidate.properties.id === record.region);
      expect(feature && containsPoint(feature, point.lng, point.lat), `${record.id}: ${point.label}`).toBe(true);
    }
  });
});

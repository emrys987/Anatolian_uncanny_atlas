import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { buildMapPins, getPinFanoutOffsets } from '../src/map/entity-pins';
import regionalGeometry from '../src/data/geo/regions.geo.json';
import { containsPoint, toGeo, toWorld } from '../src/map/geo-core.mjs';

describe('entity map pins', () => {
  const pins = buildMapPins(folkloreData);

  it('creates one separate pin for each entity and preserves all source stories once', () => {
    expect(pins).toHaveLength(69);
    expect(new Set(pins.map((pin) => pin.id)).size).toBe(pins.length);
    expect(pins.flatMap((pin) => pin.records.map((record) => record.id)).sort()).toEqual(
      folkloreData.map((record) => record.id).sort(),
    );
  });

  it('keeps only the explicitly verified Bocuk and Mir Osman story groups together', () => {
    const bocuk = pins.find((pin) => pin.id === 'bocuk-camlica');
    const mirOsman = pins.find((pin) => pin.id === 'mir-osman');
    const markut = pins.find((pin) => pin.records.some((record) => record.id === 'ege-markut'));
    const marsik = pins.find((pin) => pin.records.some((record) => record.id === 'ege-marsik'));

    expect(bocuk?.records.map((record) => record.id)).toEqual([
      'marmara-trakya-bocuk',
      'marmara-trakya-bocuk-karisi-bocuk-cadisi',
    ]);
    expect(mirOsman?.records.map((record) => record.id)).toEqual([
      'guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi',
      'guneydogu-anadolu-mir-osman-ve-nusaybin-in-cift-kismet-i',
    ]);
    expect(markut?.records).toHaveLength(1);
    expect(marsik?.records).toHaveLength(1);
    expect(pins.filter((pin) => pin.records.length > 1).map((pin) => pin.id).sort()).toEqual([
      'bocuk-camlica',
      'mir-osman',
    ]);
  });

  it('uses the chosen concise labels on pins while preserving source record names', () => {
    const chosenLabels = new Map([
      ['bocuk-camlica', 'Bocuk cadısı'],
      ['ege-heybeli-aynali', 'Heybeli'],
      ['ege-sarikli-sultan-uzun-sultan', 'Uzun Sultan'],
      ['ege-ejderha-evran', 'Evran'],
      ['ege-cadi-hortlak', 'Cadı'],
      ['ege-cingene-bohcaci', 'Bohçacı'],
      ['ege-organci-bobrekci', 'Organcı'],
      ['akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus', 'Alkuşu'],
      ['soz-varligi-ic-anadolu', 'Hortlak'],
      ['ic-anadolu-alkarisi-albasti', 'Alkarısı'],
      ['karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik', 'Cazi'],
      ['karadeniz-giresun-cepni-varyanti-cadi-cazu-cazi-oburun-yeni-doganin-cigerine-veya-kalbine-yonelmesi', 'Cazu'],
      ['karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi', 'Albız'],
      ['karadeniz-cin-ve-peri-karsilasmalari-tekinsiz-yer-ihlal-ve-ceza-motifi', 'Cin'],
      ['karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi', 'Karakoncolos'],
      ['dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant', 'Albastı'],
      ['dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu', 'Karabasan'],
    ]);

    for (const [id, label] of chosenLabels) {
      const pin = pins.find((candidate) => candidate.id === id);
      expect(pin?.name, `Expected concise pin label for ${id}`).toBe(label);
      expect(pin?.records[0]?.name, `Expected source title to remain for ${id}`).not.toBe(label);
    }
  });

  it('fans out collocated pins deterministically while retaining distinct IDs', () => {
    const buckets = new Map<string, typeof pins>();
    for (const pin of pins) {
      const key = `${pin.region}:${pin.anchor.lat}:${pin.anchor.lng}`;
      buckets.set(key, [...(buckets.get(key) ?? []), pin]);
    }
    const collocated = [...buckets.values()].find((bucket) => bucket.length > 1) ?? [];
    const offsets = getPinFanoutOffsets(collocated);
    const repeatedOffsets = getPinFanoutOffsets([...collocated].reverse());

    expect(collocated.length).toBeGreaterThan(1);
    expect(new Set(collocated.map((pin) => `${offsets.get(pin.id)?.x}:${offsets.get(pin.id)?.y}`)).size).toBe(collocated.length);
    expect([...offsets.entries()].sort()).toEqual([...repeatedOffsets.entries()].sort());
  });

  it('keeps every fanned-out pin inside its assigned region', () => {
    const offsets = getPinFanoutOffsets(pins);

    for (const pin of pins) {
      const feature = regionalGeometry.features.find((candidate) => candidate.properties.id === pin.region);
      expect(feature, `Missing region geometry for ${pin.id}`).toBeDefined();
      const [x, y] = toWorld(pin.anchor.lat, pin.anchor.lng);
      const offset = offsets.get(pin.id) ?? { x: 0, y: 0 };
      const [latitude, longitude] = toGeo(x + offset.x, y + offset.y);

      expect(containsPoint(feature!, longitude, latitude), `${pin.id} escaped ${pin.region}`).toBe(true);
    }
  });
});

import { buildElementGroups } from '../grimoire/elementGroups';
import regionalGeometry from '../data/geo/regions.geo.json';
import type { MapPin } from '../types/map-pin';
import type { FolklorRecord } from '../types/folklore';
import { containsPoint, toGeo, toWorld } from './geo-core.mjs';

const featureByRegion = new Map(regionalGeometry.features.map((feature) => [feature.properties.id, feature]));

// Pin labels are intentionally concise; full source record names remain untouched in the grimoire.
const pinDisplayNames: ReadonlyMap<string, string> = new Map([
  ['bocuk-camlica', 'Bocuk cadısı'],
  ['ege-heybeli-aynali', 'Heybeli'],
  ['ege-sarikli-sultan-uzun-sultan', 'Uzun Sultan'],
  ['ege-ejderha-evran', 'Evran'],
  ['ege-cadi-hortlak', 'Cadı'],
  ['ege-cingene-bohcaci', 'Bohçacı'],
  ['ege-organci-bobrekci', 'Organcı'],
  ['akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus', 'Alkuşu'],
  ['soz-varligi-ic-anadolu', 'Goncolos'],
  ['ic-anadolu-alkarisi-albasti', 'Alkarısı'],
  ['karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik', 'Cazi'],
  ['karadeniz-giresun-cepni-varyanti-cadi-cazu-cazi-oburun-yeni-doganin-cigerine-veya-kalbine-yonelmesi', 'Cazu'],
  ['karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi', 'Albız'],
  ['karadeniz-cin-ve-peri-karsilasmalari-tekinsiz-yer-ihlal-ve-ceza-motifi', 'Cin'],
  ['karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi', 'Karakoncolos'],
  ['dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant', 'Albastı'],
  ['dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu', 'Karabasan'],
  ['akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet', 'Alkarısı'],
  ['akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi', 'Kırk Basması'],
  ['ic-anadolu-at-binen-cin', 'Cin'],
  ['karadeniz-artvin-varyanti-cadi-oburun-insan-ve-hayvan-yavrusuna-musallat-olmasi', 'Cadı'],
  ['dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi', 'Alkarısı'],
  ['dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik', 'Kara-kura'],
  ['dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi', 'Kamos'],
  ['guneydogu-anadolu-lohusanin-koyunlar-arasindaki-golge-tarafindan-ele-gecirilmesi', 'Koyunların Arasındaki Gölge'],
  ['guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin', 'Hacire'],
  ['guneydogu-anadolu-pirabok-un-firat-a-donusu-ve-cin-ailesi-tarafindan-parcalanmasi', 'Pirabok'],
  ['guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik', 'Ğanim'],
  ['guneydogu-anadolu-kedi-bicimli-mezar-bekcisi', 'Mezar Bekçisi'],
  ['guneydogu-anadolu-sevresk-in-gece-kapi-calmasi-ve-odunlarin-sicramasi', 'Şevresk'],
  ['guneydogu-anadolu-olen-cocuklarin-serce-olarak-donusu', 'Dönen Serçeler'],
]);

// Add a pin ID here when it is ready to be opened on the hosted map.
// Unlisted IDs stay locked, including pins added later.
const unlockedPinIds: ReadonlySet<string> = new Set([
  'bocuk-camlica',
  'marmara-trakya-hortlak',
  'marmara-trakya-carsamba-karisi',
  'ege-andik',
  'ege-sarikli-sultan-uzun-sultan',
  'ege-cingene-bohcaci',
  'akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet',
  'akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus',
  'akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi',
  'ic-anadolu-at-binen-cin',
  'ic-anadolu-alkarisi-albasti',
  'ic-anadolu-sahmeran',
  'karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik',
  'karadeniz-artvin-varyanti-cadi-oburun-insan-ve-hayvan-yavrusuna-musallat-olmasi',
  'karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi',
  'dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik',
  'dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi',
  'dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu',
  'guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin',
  'guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik',
  'mir-osman',
]);

export function isMapPinUnlocked(pinId: string): boolean {
  return unlockedPinIds.has(pinId);
}

export interface FanoutOffset {
  x: number;
  y: number;
}

const SOUTHEAST_REGION_ID = 'guneydogu-anadolu';
const SOUTHEAST_PIN_EDGE_CLEARANCE = 0.08;
const SOUTHEAST_PIN_INSET_MAX_DISTANCE = 0.72;

export function buildMapPins(records: readonly FolklorRecord[]): MapPin[] {
  return buildElementGroups(records).flatMap((group) => {
    const stories = group.stories.map(({ record }) => record);
    const first = stories[0];
    if (!first) return [];
    const anchorRecord = stories.find((record) => record.geo.precision === 'place') ?? first;
    return [{
      id: group.elementId,
      region: group.region,
      name: pinDisplayNames.get(group.elementId) ?? group.name,
      kind: group.kind,
      anchor: anchorRecord.geo,
      records: stories,
    }];
  });
}

function distanceBetween(first: MapPin, second: MapPin): number {
  const middleLatitude = ((first.anchor.lat + second.anchor.lat) / 2) * Math.PI / 180;
  const eastWest = (first.anchor.lng - second.anchor.lng) * Math.cos(middleLatitude);
  const northSouth = first.anchor.lat - second.anchor.lat;
  return Math.hypot(eastWest, northSouth);
}

function isOffsetInsideRegion(pin: MapPin, offset: FanoutOffset): boolean {
  const feature = featureByRegion.get(pin.region);
  if (!feature) return false;
  const [x, y] = toWorld(pin.anchor.lat, pin.anchor.lng);
  const [latitude, longitude] = toGeo(x + offset.x, y + offset.y);
  return containsPoint(feature, longitude, latitude);
}

function isInsideWithClearance(pin: MapPin, offset: FanoutOffset): boolean {
  if (!isOffsetInsideRegion(pin, offset)) return false;
  const clearance = SOUTHEAST_PIN_EDGE_CLEARANCE;
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI) / 4;
    if (!isOffsetInsideRegion(pin, {
      x: offset.x + Math.cos(angle) * clearance,
      y: offset.y + Math.sin(angle) * clearance,
    })) return false;
  }
  return true;
}

function getSoutheastInteriorOffset(pin: MapPin): FanoutOffset {
  if (pin.region !== SOUTHEAST_REGION_ID || isInsideWithClearance(pin, { x: 0, y: 0 })) return { x: 0, y: 0 };

  const step = 0.04;
  const angleSteps = 32;
  for (let radius = step; radius <= SOUTHEAST_PIN_INSET_MAX_DISTANCE; radius += step) {
    for (let index = 0; index < angleSteps; index += 1) {
      const angle = (index * Math.PI * 2) / angleSteps;
      const candidate = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      if (isInsideWithClearance(pin, candidate)) return candidate;
    }
  }

  return { x: 0, y: 0 };
}

function constrainedOffset(
  pin: MapPin,
  angle: number,
  radius: number,
  placed: Array<{ pin: MapPin; offset: FanoutOffset }>,
  baseOffset: FanoutOffset,
): FanoutOffset {
  const angularSteps = [0, ...Array.from({ length: 24 }, (_, index) => (index % 2 === 0 ? 1 : -1) * Math.ceil((index + 1) / 2))];
  const radiusScales = [1, 0.82, 0.66, 0.5, 0.36, 0.24, 0.14, 0.07, 0.025];
  let firstValid: FanoutOffset | null = null;
  const [pinX, pinY] = toWorld(pin.anchor.lat, pin.anchor.lng);

  for (const angularStep of angularSteps) {
    const candidateAngle = angle + (angularStep * Math.PI) / 12;
    for (const radiusScale of radiusScales) {
      const candidate = {
        x: baseOffset.x + Math.cos(candidateAngle) * radius * radiusScale,
        y: baseOffset.y + Math.sin(candidateAngle) * radius * radiusScale,
      };
      const inside = pin.region === SOUTHEAST_REGION_ID
        ? isInsideWithClearance(pin, candidate)
        : isOffsetInsideRegion(pin, candidate);
      if (!inside) continue;
      firstValid ??= candidate;
      const staysSeparate = placed.every(({ pin: otherPin, offset }) => {
        const [otherX, otherY] = toWorld(otherPin.anchor.lat, otherPin.anchor.lng);
        return Math.hypot(pinX + candidate.x - otherX - offset.x, pinY + candidate.y - otherY - offset.y) >= 0.12;
      });
      if (staysSeparate) return candidate;
    }
  }

  return firstValid ?? baseOffset;
}

export function getPinFanoutOffsets(pins: readonly MapPin[], collisionRadius = 0.075): Map<string, FanoutOffset> {
  const sortedPins = [...pins].sort((left, right) => left.id.localeCompare(right.id));
  const visited = new Set<string>();
  const offsets = new Map<string, FanoutOffset>();
  const interiorOffsets = new Map(sortedPins.map((pin) => [pin.id, getSoutheastInteriorOffset(pin)]));

  for (const first of sortedPins) {
    if (visited.has(first.id)) continue;
    const cluster: MapPin[] = [];
    const queue = [first];
    visited.add(first.id);

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      cluster.push(current);
      for (const candidate of sortedPins) {
        if (visited.has(candidate.id) || candidate.region !== current.region) continue;
        if (distanceBetween(current, candidate) <= collisionRadius) {
          visited.add(candidate.id);
          queue.push(candidate);
        }
      }
    }

    if (cluster.length === 1) {
      const only = cluster[0];
      if (only) offsets.set(only.id, interiorOffsets.get(only.id) ?? { x: 0, y: 0 });
      continue;
    }

    const radius = Math.max(0.24, (cluster.length * 0.17) / (Math.PI * 2));
    const placed: Array<{ pin: MapPin; offset: FanoutOffset }> = [];
    cluster.forEach((pin, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / cluster.length;
      const offset = constrainedOffset(pin, angle, radius, placed, interiorOffsets.get(pin.id) ?? { x: 0, y: 0 });
      offsets.set(pin.id, offset);
      placed.push({ pin, offset });
    });
  }

  return offsets;
}

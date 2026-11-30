import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const regionNames = {
  'marmara-trakya': 'Marmara ve Trakya',
  ege: 'Ege',
  akdeniz: 'Akdeniz',
  'ic-anadolu': 'İç Anadolu',
  karadeniz: 'Karadeniz',
  'dogu-anadolu': 'Doğu Anadolu',
  'guneydogu-anadolu': 'Güneydoğu Anadolu',
};

const regionAnchors = {
  'marmara-trakya': { lat: 40.95, lng: 27.35 },
  ege: { lat: 38.35, lng: 28.1 },
  akdeniz: { lat: 36.75, lng: 34.2 },
  'ic-anadolu': { lat: 39.1, lng: 33.1 },
  karadeniz: { lat: 40.9, lng: 36.3 },
  'dogu-anadolu': { lat: 39.5, lng: 41.7 },
  'guneydogu-anadolu': { lat: 37.45, lng: 40.2 },
};

const placeCatalog = [
  { name: 'Çemişgezek', aliases: ['çemişgezek'], lat: 38.91, lng: 39.06 },
  { name: 'Karahallı', aliases: ['karahallı'], lat: 38.321, lng: 29.531 },
  { name: 'Kadınhanı', aliases: ['kadınhanı'], lat: 38.24, lng: 32.21 },
  { name: 'Çarşıbaşı', aliases: ['çarşıbaşı'], lat: 41.08, lng: 39.37 },
  { name: 'Nusaybin', aliases: ['nusaybin'], lat: 37.077, lng: 41.217 },
  { name: 'Şanlıurfa', aliases: ['şanlıurfa', 'urfa'], lat: 37.15, lng: 38.8 },
  { name: 'Kemaliye', aliases: ['kemaliye'], lat: 38.497, lng: 38.499 },
  { name: 'Sumbas', aliases: ['sumbas'], lat: 37.46, lng: 36.03 },
  { name: 'Kadirli', aliases: ['kadirli'], lat: 37.373, lng: 36.096 },
  { name: 'Ceyhan', aliases: ['ceyhan'], lat: 37.025, lng: 35.817 },
  { name: 'Gelibolu', aliases: ['gelibolu'], lat: 40.41, lng: 26.67 },
  { name: 'Keşan', aliases: ['keşan'], lat: 40.855, lng: 26.63 },
  { name: 'Eceabat', aliases: ['eceabat'], lat: 40.184, lng: 26.357 },
  { name: 'Şarköy', aliases: ['şarköy'], lat: 40.611, lng: 27.117 },
  { name: 'Çanakkale', aliases: ['çanakkale'], lat: 40.156, lng: 26.414 },
  { name: 'Banaz', aliases: ['banaz'], lat: 38.737, lng: 29.751 },
  { name: 'Sivaslı', aliases: ['sivaslı'], lat: 38.499, lng: 29.684 },
  { name: 'Eşme', aliases: ['eşme'], lat: 38.399, lng: 28.969 },
  { name: 'Ulubey', aliases: ['ulubey'], lat: 38.42, lng: 29.291 },
  { name: 'Dereli', aliases: ['dereli'], lat: 40.738, lng: 38.436 },
  { name: 'Doğankent', aliases: ['doğankent'], lat: 40.803, lng: 38.917 },
  { name: 'Yağlıdere', aliases: ['yağlıdere'], lat: 40.86, lng: 38.62 },
  { name: 'Çanakçı', aliases: ['çanakçı'], lat: 40.926, lng: 38.991 },
  { name: 'Tirebolu', aliases: ['tirebolu'], lat: 41.006, lng: 38.814 },
  { name: 'Midyat', aliases: ['midyat'], lat: 37.419, lng: 41.34 },
  { name: 'Savur', aliases: ['savur'], lat: 37.538, lng: 40.887 },
  { name: 'Trabzon', aliases: ['trabzon'], lat: 41.002, lng: 39.717 },
  { name: 'Giresun', aliases: ['giresun'], lat: 40.917, lng: 38.389 },
  { name: 'Rize', aliases: ['rize'], lat: 41.02083, lng: 40.52361 },
  { name: 'Bayburt', aliases: ['bayburt'], lat: 40.25, lng: 40.21667 },
  { name: 'Artvin', aliases: ['artvin'], lat: 41.18222, lng: 41.81889 },
  { name: 'Tunceli', aliases: ['tunceli'], lat: 39.107, lng: 39.548 },
  { name: 'Erzurum', aliases: ['erzurum'], lat: 39.905, lng: 41.27 },
  { name: 'Erzincan', aliases: ['erzincan'], lat: 39.75, lng: 39.5 },
  { name: 'Elazığ', aliases: ['elazığ', 'harput'], lat: 38.68, lng: 39.23 },
  { name: 'Bingöl', aliases: ['bingöl'], lat: 38.885, lng: 40.49861 },
  { name: 'Kars', aliases: ['kars'], lat: 40.601, lng: 43.097 },
  { name: 'İzmir', aliases: ['izmir'], lat: 38.423, lng: 27.142 },
  { name: 'Adana', aliases: ['adana', 'çukurova'], lat: 37.001667, lng: 35.328889 },
  { name: 'Denizli', aliases: ['denizli'], lat: 37.77639, lng: 29.08611 },
  { name: 'Konya', aliases: ['konya'], lat: 37.86667, lng: 32.48333 },
  { name: 'Mardin', aliases: ['mardin'], lat: 37.31111, lng: 40.74361 },
  { name: 'Edirne', aliases: ['edirne'], lat: 41.681, lng: 26.56 },
  { name: 'Çanakkale', aliases: ['çanakkale'], lat: 40.15556, lng: 26.41444 },
  { name: 'Uşak', aliases: ['uşak'], lat: 38.68333, lng: 29.41667 },
];

const regionFeatures = new Map(
  JSON.parse(readFileSync(resolve(process.cwd(), 'src/data/geo/regions.geo.json'), 'utf8')).features
    .map((feature) => [feature.properties.id, feature]),
);
const placeRegions = new Map([
  ['Çemişgezek', 'dogu-anadolu'], ['Karahallı', 'ege'], ['Kadınhanı', 'ic-anadolu'], ['Çarşıbaşı', 'karadeniz'],
  ['Nusaybin', 'guneydogu-anadolu'], ['Şanlıurfa', 'guneydogu-anadolu'], ['Kemaliye', 'dogu-anadolu'],
  ['Sumbas', 'akdeniz'], ['Kadirli', 'akdeniz'], ['Ceyhan', 'akdeniz'], ['Gelibolu', 'marmara-trakya'],
  ['Keşan', 'marmara-trakya'], ['Eceabat', 'marmara-trakya'], ['Şarköy', 'marmara-trakya'],
  ['Çanakkale', 'marmara-trakya'], ['Banaz', 'ege'], ['Sivaslı', 'ege'], ['Eşme', 'ege'], ['Ulubey', 'ege'],
  ['Dereli', 'karadeniz'], ['Doğankent', 'karadeniz'], ['Yağlıdere', 'karadeniz'], ['Çanakçı', 'karadeniz'],
  ['Tirebolu', 'karadeniz'], ['Midyat', 'guneydogu-anadolu'], ['Savur', 'guneydogu-anadolu'],
  ['Trabzon', 'karadeniz'], ['Giresun', 'karadeniz'], ['Rize', 'karadeniz'], ['Bayburt', 'karadeniz'],
  ['Artvin', 'karadeniz'], ['Tunceli', 'dogu-anadolu'], ['Erzurum', 'dogu-anadolu'], ['Erzincan', 'dogu-anadolu'],
  ['Elazığ', 'dogu-anadolu'], ['Bingöl', 'dogu-anadolu'], ['Kars', 'dogu-anadolu'], ['İzmir', 'ege'],
  ['Adana', 'akdeniz'], ['Denizli', 'ege'], ['Konya', 'ic-anadolu'], ['Mardin', 'guneydogu-anadolu'],
  ['Edirne', 'marmara-trakya'], ['Uşak', 'ege'],
]);
const interiorSampleCache = new Map();

function polygons(feature) {
  return feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const currentPoint = ring[index];
    const previousPoint = ring[previous];
    if (!currentPoint || !previousPoint) continue;
    if ((currentPoint[1] > lat) !== (previousPoint[1] > lat)
      && lng < ((previousPoint[0] - currentPoint[0]) * (lat - currentPoint[1])) / (previousPoint[1] - currentPoint[1]) + currentPoint[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function isInsideRegion(region, lng, lat) {
  const feature = regionFeatures.get(region);
  if (!feature) return false;
  return polygons(feature).some((polygon) => pointInRing(lng, lat, polygon[0])
    && !polygon.slice(1).some((hole) => pointInRing(lng, lat, hole)));
}

function interiorSamples(region) {
  const cached = interiorSampleCache.get(region);
  if (cached) return cached;
  const feature = regionFeatures.get(region);
  if (!feature) return [];
  const rings = polygons(feature).flat(2);
  const minLng = Math.min(...rings.map(([lng]) => lng));
  const maxLng = Math.max(...rings.map(([lng]) => lng));
  const minLat = Math.min(...rings.map(([, lat]) => lat));
  const maxLat = Math.max(...rings.map(([, lat]) => lat));
  const step = 0.02;
  const result = [];
  for (let lat = minLat; lat <= maxLat; lat += step) {
    for (let lng = minLng; lng <= maxLng; lng += step) {
      if (isInsideRegion(region, lng, lat)) result.push({ lat, lng });
    }
  }
  interiorSampleCache.set(region, result);
  return result;
}

function placeInsideRegion(region, point) {
  if (isInsideRegion(region, point.lng, point.lat)) return { lat: point.lat, lng: point.lng };
  const cosine = Math.cos(point.lat * Math.PI / 180);
  let nearest = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const sample of interiorSamples(region)) {
    const distance = ((sample.lng - point.lng) * cosine) ** 2 + (sample.lat - point.lat) ** 2;
    if (distance < nearestDistance) {
      nearest = sample;
      nearestDistance = distance;
    }
  }
  return nearest ? { lat: nearest.lat, lng: nearest.lng } : regionAnchors[region];
}

function fold(value) {
  return value
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('tr-TR');
}

function isBroadLocation(location) {
  return /(?:genellenemeyen|çeşitli bölgeler|birçok yeri|ilçe\/köy|kırsal çevre|sahası genelinde|bölgesel varyant|il adı verilmez|özgül yer bilgisi yok|çeşitli yerler|saha genelinde|doğu anadolu'nun|anadolu'nun çeşitli|genel inanç|karşılaştırmalı|tek bir yerleşimle sınırlamaz|her sözlük maddesi|tek tek ilçe|genel anlatı repertuarı|kesinleştirilmemiş|yöresi|sahası|bölgesi|çevres)/iu.test(location);
}

export function resolveGeo(record) {
  const normalizedLocation = fold(record.location);
  const matches = placeCatalog
    .flatMap((place) => place.aliases.map((alias) => ({ place, alias, index: normalizedLocation.indexOf(fold(alias)) })))
    .filter((match) => match.index >= 0 && placeRegions.get(match.place.name) === record.region)
    .sort((left, right) => left.index - right.index || right.alias.length - left.alias.length);

  if (matches.length > 0) {
    const match = matches[0];
    if (!match) return regionalPoint(record);
    const { place } = match;
    if (isBroadLocation(record.location)) {
      const uniquePlaces = [...new Map(matches.map((entry) => [entry.place.name, entry.place])).values()];
      const lat = uniquePlaces.reduce((total, item) => total + item.lat, 0) / uniquePlaces.length;
      const lng = uniquePlaces.reduce((total, item) => total + item.lng, 0) / uniquePlaces.length;
      const label = uniquePlaces.length > 3
        ? `Yaklaşık — ${place.name} sahası`
        : uniquePlaces.length > 1
          ? `Yaklaşık — ${uniquePlaces[0]?.name}–${uniquePlaces.at(-1)?.name} hattı`
          : `Yaklaşık — ${place.name} çevresi`;
      const point = placeInsideRegion(record.region, { lat, lng });
      return { ...point, label, precision: 'region' };
    }
    const mostSpecific = [...matches].sort((left, right) => right.alias.length - left.alias.length || left.index - right.index)[0];
    const exactPlace = mostSpecific?.place ?? place;
    const point = placeInsideRegion(record.region, exactPlace);
    const snapped = point.lat !== exactPlace.lat || point.lng !== exactPlace.lng;
    return {
      ...point,
      label: snapped ? `Yaklaşık — ${exactPlace.name} çevresi` : exactPlace.name,
      precision: snapped ? 'region' : 'place',
    };
  }

  return regionalPoint(record);
}

function regionalPoint(record) {
  const anchor = regionAnchors[record.region] ?? { lat: 39, lng: 35 };
  const regionName = regionNames[record.region] ?? 'Anadolu';
  return {
    lat: anchor.lat,
    lng: anchor.lng,
    label: `Yaklaşık — ${regionName}`,
    precision: 'region',
  };
}

export { placeCatalog, regionAnchors };

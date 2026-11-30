import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFolkloreSource } from './folklore-source.mjs';
import { resolveGeo } from './geo-placements.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const sourcePath = resolve(root, 'anadolu-korku-hikayeleri-derlemesi.md');
const outputPath = resolve(root, 'src/data/folkloreData.ts');

const variantGroups = new Map([
  ['marmara-trakya:1', 'bocuk-camlica'],
  ['marmara-trakya:2', 'bocuk-camlica'],
  ['ege:4', 'markut-usak'],
  ['ege:5', 'markut-usak'],
  ['ic-anadolu:1', 'at-binen-varlik'],
  ['ic-anadolu:2', 'at-binen-varlik'],
  ['dogu-anadolu:8', 'at-binen-varlik'],
  ['akdeniz:1', 'alkarisi-regional'],
  ['akdeniz:2', 'alkarisi-regional'],
  ['akdeniz:3', 'alkarisi-regional'],
  ['karadeniz:1', 'alkarisi-regional'],
  ['karadeniz:6', 'alkarisi-regional'],
  ['dogu-anadolu:2', 'alkarisi-regional'],
  ['dogu-anadolu:3', 'alkarisi-regional'],
  ['dogu-anadolu:4', 'alkarisi-regional'],
]);

function fold(value) {
  return value
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('tr-TR');
}

function normalizeNarrativeType(raw) {
  const value = fold(raw);
  if (value.includes('soz varligi')) return 'Söz Varlığı';

  const isNegativeMemorat = /memorat degil|memorat olarak siniflandirilmamistir|memorat olduguna dair yeterli veri yok/u.test(value);
  const hasMemorat = value.includes('memorat') && !isNegativeMemorat;
  const hasLegend = value.includes('efsane');
  const hasBelief = value.includes('inanis') || value.includes('inanc');
  const categoryCount = Number(hasMemorat) + Number(hasLegend) + Number(hasBelief);

  if (categoryCount > 1) return 'Karma';
  if (hasMemorat) return 'Memorat';
  if (hasLegend) return 'Efsane';
  if (hasBelief) return 'Halk İnanışı';
  return 'Karma';
}

function normalizeConfidence(raw) {
  const value = fold(raw);
  const low = value.includes('dusuk');
  const medium = value.includes('orta');
  const high = value.includes('yuksek');
  if (low && (medium || high)) return 'Karma';
  if (low) return 'Düşük';
  if (medium && high) return 'Orta-Yüksek';
  if (high) return 'Yüksek';
  if (medium) return 'Orta';
  return 'Karma';
}

function normalizeRecord(sourceRecord) {
  const { sourceNumber, regionName, directSourceIndices, ...sourceFields } = sourceRecord;
  const confidence = normalizeConfidence(sourceRecord.confidenceRaw);
  const variantOf = variantGroups.get(`${sourceRecord.region}:${sourceNumber}`);
  const lowConfidence = fold(sourceRecord.confidenceRaw).includes('dusuk');
  const record = {
    ...sourceFields,
    geo: resolveGeo(sourceRecord),
    narrativeType: normalizeNarrativeType(sourceRecord.narrativeTypeRaw),
    confidence,
    sources: sourceRecord.sources,
  };
  if (variantOf) record.variantOf = variantOf;
  if (lowConfidence) record.lowConfidence = true;
  return record;
}

const sourceText = readFileSync(sourcePath, 'utf8');
const records = parseFolkloreSource(sourceText).map(normalizeRecord);
const generated = `import type { FolklorRecord } from '../types/folklore';\n\nexport const folkloreData = ${JSON.stringify(records, null, 2)} satisfies FolklorRecord[];\n`;
writeFileSync(outputPath, generated, 'utf8');
console.log(`Generated ${records.length} folklore records at ${outputPath}`);

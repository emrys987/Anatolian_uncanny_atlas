import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFolkloreSource } from './folklore-source.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const sourcePath = resolve(root, 'anadolu-korku-hikayeleri-derlemesi.md');
const dataPath = resolve(root, 'src/data/folkloreData.ts');
const expectedCounts = [7, 14, 7, 8, 10, 8, 17];

const source = parseFolkloreSource(readFileSync(sourcePath, 'utf8'));
const generatedText = readFileSync(dataPath, 'utf8');
const counts = new Map();
for (const record of source) counts.set(record.region, (counts.get(record.region) ?? 0) + 1);

if (source.length !== 71) throw new Error(`Kaynakta 71 kayıt bekleniyordu, ${source.length} bulundu.`);
if (JSON.stringify([...counts.values()]) !== JSON.stringify(expectedCounts)) {
  throw new Error(`Bölge dağılımı uyuşmuyor: ${JSON.stringify([...counts.values()])}`);
}
for (const record of source) {
  if (!generatedText.includes(JSON.stringify(record.id))) throw new Error(`Veride kayıt yok: ${record.id}`);
  if (!record.summary.trim()) throw new Error(`Özet boş: ${record.id}`);
  if (record.sources.length === 0) throw new Error(`Kaynak URL yok: ${record.id}`);
  if (!record.sources.every((sourceRef) => /^https?:\/\//u.test(sourceRef.url))) {
    throw new Error(`Geçersiz Kaynak URL: ${record.id}`);
  }
}
console.log('Kaynak denetimi tamamlandı: 71 kayıt, bölge dağılımı, özetler ve kaynak URL’leri doğrulandı.');

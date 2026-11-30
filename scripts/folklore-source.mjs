const regionDefinitions = [
  { id: 'marmara-trakya', name: 'Marmara ve Trakya' },
  { id: 'ege', name: 'Ege' },
  { id: 'akdeniz', name: 'Akdeniz' },
  { id: 'ic-anadolu', name: 'İç Anadolu' },
  { id: 'karadeniz', name: 'Karadeniz' },
  { id: 'dogu-anadolu', name: 'Doğu Anadolu' },
  { id: 'guneydogu-anadolu', name: 'Güneydoğu Anadolu' },
];

const fallbackMotifs = new Map([
  ['ic-anadolu:1', ['atlara gizlice binme', 'katranla yakalama', 'sazlık ve köy sınırı', 'bal ve bereket']],
  ['ic-anadolu:2', ['gece atlara binme', 'terli ve yorgun at', 'yeleye zift sürme', 'iğneyle esir etme', 'çocuğun kandırılması']],
  ['ic-anadolu:3', ['Tanrı misafiri', 'kış günü yolcu', 'görünmeyen bereket', 'köy odası eşiği']],
  ['ic-anadolu:4', ['ıssız dağ', 'ölüm beklentisi', 'Şahmeran ile karşılaşma', 'sarı inek sütüyle şifa']],
  ['ic-anadolu:5', ['ölümden sonra dönme', 'hortlak ve cadı adları', 'çocuk korkutma', 'karanlıkta dolaşma']],
  ['ic-anadolu:6', ['uyku sırasında boğaz sıkma', 'altın fes', 'delik avuç', 'fesi ele geçirme']],
  ['ic-anadolu:7', ['boğarak öldürme', 'yeme', 'göbekte yavru', 'idrarla uzaklaştırma']],
  ['ic-anadolu:8', ['lohusa ve bebek tehdidi', 'ciğer yeme', 'gece yalnızlığı', 'iğneyle yakalama', 'lohusa korunması']],
  ['karadeniz:1', ['lohusa ve yeni doğan', 'dişi saldırgan varlık', 'doğum sonrası eşik mekânı', 'cazi adı']],
  ['karadeniz:2', ['yeni doğanın ciğer veya kalbinin yenmesi', 'hastalık ve ölüm', 'doğum evi', 'korunma arayışı']],
  ['karadeniz:3', ['doğum sonrası tehdit', 'yeni doğan ve hayvan yavrusu', 'doğum evinin korunması', 'cadı/obur adları']],
  ['karadeniz:4', ['doğum sonrası dönem', 'yeni doğan ve hayvan yavrusu', 'hastalık ve ölüm ihtimali', 'cadı/obur adları']],
  ['karadeniz:5', ['doğum sonrası dönem', 'insan ve hayvan yavrusu', 'hastalık ve ölüm ihtimali', 'cadı/obur adları']],
  ['karadeniz:6', ['lohusa tehdidi', 'yeni doğan tehdidi', 'doğum evinin korunması', 'alkarısı ve cadı ayrımı']],
  ['karadeniz:7', ['tekinsiz mekân', 'cin ve peri karşılaşması', 'su, ağaç, dağ ve mağara', 'eşik alan']],
  ['karadeniz:8', ['mekân sınırının ihlali', 'korkutulma ve cezalandırılma', 'su, dağ, orman ve mağara', 'memorat']],
  ['karadeniz:9', ['kış gecesi korku varlığı', 'congolos adı', 'yerel anlatı ayrıntısının sınırlılığı']],
  ['karadeniz:10', ['su kaynakları', 'kutsal ve koruyucu su', 'su çevresinde sakınma', 'Aksu Festivali ve Mayıs Yedisi']],
]);

const fallbackReferenceNumbers = new Map([
  ['karadeniz:10', [21]],
]);

const sourceHeading = /^#{2,3}\s+(\d+)\.\s+(.+)$/u;
const anyHeading = /^(#{1,6})\s+/u;

function foldTurkish(value) {
  return value
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('tr-TR');
}

export function slugFor(record) {
  return `${record.region}-${record.name}`
    .normalize('NFD')
    .replaceAll('ı', 'i')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');
}

function fieldKind(rawLabel) {
  const label = foldTurkish(rawLabel).replace(/[.:()]/gu, '').trim();
  if (label.startsWith('anlati ozeti') || label === 'ozet' || label.startsWith('ozet ')) return 'summary';
  if (label === 'ad' || label === 'ad varlik') return 'name';
  if (label === 'yer') return 'location';
  if (label === 'anlati turu') return 'narrativeType';
  if (label === 'guven' || label === 'guven duzeyi') return 'confidence';
  if (label === 'korku motifleri' || label === 'motifler' || label === 'motif') return 'motifs';
  if (label.startsWith('dogrudan kaynak')) return 'directSources';
  if (label === 'kaynak url') return 'sourceUrls';
  return null;
}

function readSourceField(line) {
  const match = line.match(/^\*\*([^*]+)\*\*\s*(.*)$/u);
  if (!match) return null;
  const kind = fieldKind(match[1]);
  return kind ? { kind, value: match[2].trim() } : null;
}

function parseLinkedSources(block) {
  const fieldLines = block.filter((line) => readSourceField(line)?.kind === 'sourceUrls');
  const searchLines = fieldLines.length > 0 ? fieldLines : block;
  const joined = searchLines.join('\n');
  const sources = [];
  const seen = new Set();
  const linkPattern = /\[(\d+)\]\((https?:\/\/[^)\s]+)\)/gu;
  for (const match of joined.matchAll(linkPattern)) {
    const index = Number(match[1]);
    const url = match[2];
    if (seen.has(url)) continue;
    seen.add(url);
    sources.push({ index, label: `[${index}]`, url });
  }
  return sources;
}

function parseReferences(lines) {
  const start = lines.findIndex((line) => line.trim() === '## References');
  if (start < 0) return new Map();
  const references = new Map();
  const pattern = /^\s*(\d+)\.\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/u;
  for (const line of lines.slice(start + 1)) {
    const match = line.match(pattern);
    if (match) references.set(Number(match[1]), { index: Number(match[1]), label: match[2], url: match[3] });
  }
  return references;
}

function parseMotifDirectory(lines) {
  const start = lines.findIndex((line) => line.trim() === '## Motif dizini');
  if (start < 0) return new Map();
  const end = lines.findIndex((line, index) => index > start && /^##\s/u.test(line));
  const regionByName = new Map(regionDefinitions.map((region) => [region.name, region.id]));
  const directory = new Map();
  const pattern = /^-\s+\*\*(\d+)\.\s+(.+?)\*\*\s+—\s+([^:]+):\s*(.+)$/u;
  for (const line of lines.slice(start + 1, end < 0 ? lines.length : end)) {
    const match = line.match(pattern);
    if (!match) continue;
    const region = regionByName.get(match[3].trim());
    if (!region) continue;
    directory.set(`${region}:${Number(match[1])}`, splitMotifs(match[4]));
  }
  return directory;
}

function splitMotifs(value) {
  return value
    .split(/[;；]/u)
    .map((motif) => motif.trim().replace(/[.。]$/u, ''))
    .filter(Boolean);
}

function parseRecord({ region, number, block, motifDirectory }) {
  const headingMatch = block[0].match(sourceHeading);
  if (!headingMatch) return null;

  const title = headingMatch[2].trim();
  const fields = new Map();
  const summaryLines = [];
  const motifParts = [];

  for (const line of block.slice(1)) {
    const field = readSourceField(line);
    if (field) {
      const values = fields.get(field.kind) ?? [];
      values.push(field.value);
      fields.set(field.kind, values);
      if (field.kind === 'summary' && field.value) summaryLines.push(field.value);
      if (field.kind === 'motifs' && field.value) motifParts.push(...splitMotifs(field.value));
      continue;
    }

    if (!line.trim()) {
      if (summaryLines.length > 0) summaryLines.push('');
      continue;
    }
    if (anyHeading.test(line)) continue;
    summaryLines.push(line.trim());
  }

  const first = (kind) => (fields.get(kind) ?? []).find(Boolean) ?? '';
  const titleParts = title.split(/\s+—\s+/u);
  const headingName = titleParts[0].trim();
  const nameValue = first('name').split(';')[0].trim();
  const name = (nameValue || headingName).replace(/[.。]$/u, '').trim();
  const location = first('location').trim() || titleParts.slice(1).join(' — ').trim();
  const summary = summaryLines.join('\n').replace(/\n{3,}/gu, '\n\n').trim();
  const sources = parseLinkedSources(block);
  const explicitMotifs = [...new Set(motifParts)];
  const motifs = explicitMotifs.length > 0
    ? explicitMotifs
    : motifDirectory.get(`${region.id}:${number}`) ?? fallbackMotifs.get(`${region.id}:${number}`) ?? [];
  const directSourceIndices = [...new Set((fields.get('directSources') ?? [])
    .flatMap((value) => [...value.matchAll(/\[(\d+)\]/gu)].map((match) => Number(match[1]))) )];

  return {
    id: '',
    sourceNumber: number,
    region: region.id,
    regionName: region.name,
    name,
    location,
    summary: summary || 'Kaynak dosyada ayrıca bir anlatı özeti verilmemiştir.',
    motifs,
    narrativeTypeRaw: first('narrativeType').trim() || 'Kaynak dosyada ayrı bir anlatı türü etiketi verilmemiştir.',
    confidenceRaw: first('confidence').trim() || 'Kaynak dosyada ayrı bir güven düzeyi etiketi verilmemiştir.',
    sources,
    directSourceIndices,
  };
}

export function parseFolkloreSource(markdown) {
  const lines = markdown.replace(/\r\n?/gu, '\n').split('\n');
  const parsed = [];
  const motifDirectory = parseMotifDirectory(lines);
  const references = parseReferences(lines);

  for (let regionIndex = 0; regionIndex < regionDefinitions.length; regionIndex += 1) {
    const region = regionDefinitions[regionIndex];
    const start = lines.findIndex((line) => line.trim() === `## ${region.name}`);
    if (start < 0) throw new Error(`Bölge başlığı bulunamadı: ${region.name}`);

    const nextRegion = regionDefinitions[regionIndex + 1];
    const end = nextRegion
      ? lines.findIndex((line, index) => index > start && line.trim() === `## ${nextRegion.name}`)
      : lines.length;
    if (end < 0) throw new Error(`Sonraki bölge başlığı bulunamadı: ${nextRegion.name}`);

    const starts = [];
    for (let index = start + 1; index < end; index += 1) {
      if (sourceHeading.test(lines[index])) starts.push(index);
    }

    for (const [recordIndex, recordStart] of starts.entries()) {
      const headerLevel = lines[recordStart].match(anyHeading)?.[1].length ?? 3;
      const nextStart = starts[recordIndex + 1] ?? end;
      let recordEnd = nextStart;
      for (let index = recordStart + 1; index < nextStart; index += 1) {
        const headingLevel = lines[index].match(anyHeading)?.[1].length;
        if (headingLevel !== undefined && headingLevel <= headerLevel) {
          recordEnd = index;
          break;
        }
      }

      const recordNumber = Number(lines[recordStart].match(sourceHeading)?.[1]);
      const record = parseRecord({ region, number: recordNumber, block: lines.slice(recordStart, recordEnd), motifDirectory });
      if (!record) continue;
      record.id = slugFor(record);
      parsed.push(record);
    }
  }

  const regionalSourceMap = new Map();
  for (const record of parsed) {
    if (record.directSourceIndices.length === 0 || record.sources.length === 0) continue;
    const pairCount = Math.min(record.directSourceIndices.length, record.sources.length);
    for (let index = 0; index < pairCount; index += 1) {
      const key = `${record.region}:${record.directSourceIndices[index]}`;
      const urls = regionalSourceMap.get(key) ?? [];
      if (!urls.some((source) => source.url === record.sources[index].url)) urls.push(record.sources[index]);
      regionalSourceMap.set(key, urls);
    }
  }

  for (const record of parsed) {
    if (record.sources.length > 0) continue;
    const inferred = record.directSourceIndices.flatMap((index) => regionalSourceMap.get(`${record.region}:${index}`) ?? []);
    const inlineReferences = [...record.summary.matchAll(/\[(\d+)\]/gu)]
      .map((match) => references.get(Number(match[1])))
      .filter(Boolean);
    const fallbackNumbers = fallbackReferenceNumbers.get(`${record.region}:${record.sourceNumber}`) ?? [];
    const explicitFallbacks = fallbackNumbers.map((index) => references.get(index)).filter(Boolean);
    const sources = inferred.length > 0 ? inferred : explicitFallbacks.length > 0 ? explicitFallbacks : inlineReferences;
    record.sources = [...new Map(sources.map((source) => [source.url, source])).values()];
  }

  return parsed;
}

export { regionDefinitions };

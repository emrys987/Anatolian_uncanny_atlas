import type { FolklorRecord } from '../types/folklore';

export interface GrimoireContent {
  opening: string;
  continuationPages: string[];
}

interface CuratedStoryText {
  opening: string;
  continuation: string;
}

const OPENING_WORD_LIMIT = 34;
const STORY_PAGE_WORD_LIMIT = 40;

const curatedGrimoireContent: Partial<Record<string, CuratedStoryText>> = {
  'marmara-trakya-bocuk': {
    opening: 'Çamlıca’da Bocuk gecesi 6 Ocak’tır; kışın en sert gecesinde beyaz, insan biçimli bir varlığın dolaştığı anlatılır. Ev halkı hayvanlarını, özellikle yeni doğum yapmış inekleri korumak için kabak tatlısı pişirir. Herkes bir lokma yer; bir tepsi ahırın çatısına bırakılır.',
    continuation: 'Kabağı yemeyen kişinin sırtına Bocuk’un bineceği de söylenir. Çocuklara Bocuk hikâyeleri anlatılır; gençler beyaz çarşaf ve makyajla dolaşıp pencereleri tıklatır, “Bocuk geliyor” diye komşuları korkutur. Kaynak, festivalin 2004’ten sonra kamusallaştığını, ev içi kabak pişirme ve korkutma ritüellerinin daha eski olduğunu belirtir. Bocuk Karısı/Cadısı ayrı kayıttır.',
  },
  'ege-markut': {
    opening: 'Uşak’ta Markut, köy evlerinde tandırın üstünde tasavvur edilen siyah, insanımsı bir varlıktır. Tandıra yaklaşan ya da söz dinlemeyen çocuğu alıp götüreceği söylenir. Korkunun ardında tandır ateşinin gerçek tehlikesi vardır.',
    continuation: '“Markut sepetini sarkut, bunlar durmuyorlar gel götür” tekerlemesi, varlığı çocukları korkutmak için çağırır. Uşak kaydında Markut kuş değildir; başka geleneklerdeki dev kuş Bürküt anlatısıyla özdeşleştirilmez. Kaynak onun kökenini kesinleştirmez.',
  },
  'ic-anadolu-enkebit': {
    opening: 'Popüler bir galeri yazısı Enkebit’i altın fesli, sağ avucunun ortası delik bir varlık diye tanıtır. Aynı kısa anlatıda, uyuyan insanların boğazını sıkarak onları boğmaya çalıştığı ileri sürülür.',
    continuation: 'Bu aktarıma göre fesini ele geçiren kişiye Enkebit dokunmaz. Kaynakta köy, anlatıcı ve derleme tarihi yoktur; İç Anadolu’ya ait bir saha memoratı olduğu doğrulanmamıştır. Bu sayfa yalnızca popüler metindeki iddiayı aktarır, yeni bir karşılaşma ya da korunma ayrıntısı eklemez.',
  },
};

function removeInlineReferences(text: string): string {
  return text
    .replace(/\*\*/gu, '')
    .replace(/\s*\[\d+\](?=\s|$)/gu, '')
    .replace(/[ \t]+\n/gu, '\n')
    .trim();
}

function splitSummary(summary: string): string {
  const cleanSummary = removeInlineReferences(summary);
  return cleanSummary;
}

function splitAtWordLimit(text: string, limit: number): [string, string] {
  const words = text.split(/\s+/u).filter(Boolean);
  if (words.length <= limit) return [text, ''];
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/gu)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
  let opening = '';
  let rest = '';
  for (const sentence of sentences) {
    if (!rest && `${opening} ${sentence}`.trim().split(/\s+/u).length <= limit) opening = `${opening} ${sentence}`.trim();
    else rest = `${rest} ${sentence}`.trim();
  }
  if (!rest) {
    opening = words.slice(0, limit).join(' ');
    rest = words.slice(limit).join(' ');
  }
  return [opening, rest];
}

function makeContinuationPages(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/gu)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
  const pages: string[] = [];
  let page = '';
  for (const sentence of sentences) {
    const sentenceWords = sentence.split(/\s+/u);
    if (sentenceWords.length > STORY_PAGE_WORD_LIMIT) {
      if (page) pages.push(page);
      page = '';
      for (let index = 0; index < sentenceWords.length; index += STORY_PAGE_WORD_LIMIT) {
        pages.push(sentenceWords.slice(index, index + STORY_PAGE_WORD_LIMIT).join(' '));
      }
      continue;
    }
    if (page && `${page} ${sentence}`.split(/\s+/u).length > STORY_PAGE_WORD_LIMIT) {
      pages.push(page);
      page = sentence;
    } else page = `${page} ${sentence}`.trim();
  }
  if (page) pages.push(page);
  if (pages.length === 0) pages.push(text.trim());
  if (pages.length % 2 === 0) {
    const longestIndex = pages.reduce((best, candidate, index) => candidate.length > pages[best]!.length ? index : best, 0);
    const longestWords = pages[longestIndex]!.split(/\s+/u);
    const midpoint = Math.ceil(longestWords.length / 2);
    const first = longestWords.slice(0, midpoint).join(' ');
    const second = longestWords.slice(midpoint).join(' ');
    pages.splice(longestIndex, 1, first, second);
  }
  return pages;
}

export function getGrimoireContent(record: FolklorRecord): GrimoireContent {
  const curated = curatedGrimoireContent[record.id];
  const fullNarrative = curated
    ? `${curated.opening} ${curated.continuation}`
    : splitSummary(record.summary);
  const wordCount = fullNarrative.split(/\s+/u).filter(Boolean).length;
  const [opening, rest] = splitAtWordLimit(fullNarrative, Math.min(OPENING_WORD_LIMIT, Math.max(1, Math.ceil(wordCount / 2))));
  return {
    opening,
    continuationPages: rest ? makeContinuationPages(rest) : [],
  };
}

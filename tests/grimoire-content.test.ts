import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { getGrimoireContent } from '../src/grimoire/content';

describe('grimoire narrative content', () => {
  it('provides a source-grounded opening and continuation for the pilot records', () => {
    const bocuk = folkloreData.find((record) => record.id === 'marmara-trakya-bocuk');
    const markut = folkloreData.find((record) => record.id === 'ege-markut');
    const enkebit = folkloreData.find((record) => record.id === 'ic-anadolu-enkebit');
    if (!bocuk || !markut || !enkebit) throw new Error('Expected the three pilot records.');

    expect(getGrimoireContent(bocuk).opening).toContain('6 Ocak');
    expect(getGrimoireContent(markut).continuationPages.join(' ')).toContain('Markut sepetini sarkut');
    expect(getGrimoireContent(enkebit).opening).toContain('Popüler');
    expect(getGrimoireContent(enkebit).continuationPages.join(' ')).toContain('köy');
  });

  it('provides readable page copy for every record without altering its source summary', () => {
    for (const record of folkloreData) {
      const sourceSummary = record.summary;
      const content = getGrimoireContent(record);
      expect(content.opening.trim(), record.id).not.toBe('');
      expect(content.continuationPages.length, record.id).toBeGreaterThan(0);
      expect(content.continuationPages.length % 2, record.id).toBe(1);
      expect(content.continuationPages.every((page) => page.trim().length > 0), record.id).toBe(true);
      expect(content.continuationPages.every((page) => page.split(/\s+/u).length <= 40), record.id).toBe(true);
      expect(record.summary, record.id).toBe(sourceSummary);
    }
  });

  it('removes inline citations from the reading copy while preserving source URLs separately', () => {
    const record = folkloreData.find((item) => item.id === 'ic-anadolu-enkebit');
    if (!record) throw new Error('Expected the Enkebit record.');
    const content = getGrimoireContent(record);

    expect(`${content.opening} ${content.continuationPages.join(' ')}`).not.toMatch(/\[\d+\]/u);
    expect(record.sources[0]?.url).toContain('milliyet.com.tr');
  });
});

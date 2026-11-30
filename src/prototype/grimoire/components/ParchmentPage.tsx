import type { FolklorRecord } from '../../../types/folklore';
import type { ElementGroup } from '../elementGroups';
import { HandwrittenNarrative } from './HandwrittenNarrative';
import { PageOrnament } from './PageOrnament';
import { SilverIllustration } from './SilverIllustration';

interface ParchmentPageProps {
  group: ElementGroup;
  record: FolklorRecord;
  storyNumber: number;
  storyCount: number;
  decorative?: boolean;
}

export function ParchmentPage({
  group,
  record,
  storyNumber,
  storyCount,
  decorative = false,
}: ParchmentPageProps) {
  const illustrationSide = record.art?.illustrationSide ?? (storyNumber % 2 === 1 ? 'top' : 'bottom');

  return (
    <article
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${record.name} hikâyesi`}
      className={`parchment-page parchment-page--${illustrationSide}`}
      data-page={storyNumber - 1}
      inert={decorative}
    >
      <PageOrnament />
      <div className="parchment-page__scroll">
        <header className="parchment-page__header">
          <p className="parchment-page__collection">{group.name}</p>
          <h2>{record.name}</h2>
          <p className="parchment-page__location">
            <span aria-hidden="true" className="parchment-page__location-mark">⌖</span>
            {record.location}
          </p>
          <div className="parchment-page__badges">
            <span className="parchment-badge">{record.narrativeType}</span>
            <span className={`parchment-badge parchment-badge--confidence${record.lowConfidence ? ' is-low' : ''}`}>
              <span aria-hidden="true" className="parchment-badge__dot" />
              {record.confidence}
            </span>
          </div>
        </header>

        <SilverIllustration record={record} side={illustrationSide} />

        <section className="parchment-page__narrative" aria-label="Hikâye özeti">
          <HandwrittenNarrative summary={record.summary} />
        </section>

        <footer className="parchment-page__traces">
          <div className="parchment-page__motifs">
            <h3>Hikâyenin izleri</h3>
            <div className="motif-list">
              {record.motifs.map((motif) => (
                <span className="motif-tag" key={motif}>{motif}</span>
              ))}
            </div>
          </div>
          <div className="parchment-page__confidence-note">
            <h3>Saha değerlendirmesi</h3>
            <p>{record.confidenceRaw}</p>
          </div>
          <div className="parchment-page__sources">
            <h3>Kaynaklar</h3>
            <ul>
              {record.sources.map((source) => (
                <li key={`${source.index}-${source.url}`}>
                  {decorative ? (
                    <span>{source.label} · {source.url}</span>
                  ) : (
                    <a href={source.url} rel="noreferrer" target="_blank">
                      <span>{source.label}</span>
                      <span className="source-link__url">{source.url}</span>
                      <span aria-hidden="true" className="source-link__icon">↗</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </footer>
      </div>
      <span aria-hidden="true" className="parchment-page__folio-number">
        {String(storyNumber).padStart(2, '0')} <span>/</span> {String(storyCount).padStart(2, '0')}
      </span>
    </article>
  );
}

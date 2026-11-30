import type { FolklorRecord } from '../../types/folklore';
import { PageOrnament } from './PageOrnament';

interface VariantComparisonPageProps {
  records: readonly FolklorRecord[];
  currentRecordId: string;
  pageNumber: number;
  onSelectVariant: (record: FolklorRecord) => void;
}

export function VariantComparisonPage({ records, currentRecordId, pageNumber, onSelectVariant }: VariantComparisonPageProps) {
  return (
    <article aria-label="Bölgesel varyant karşılaştırması" className="parchment-page parchment-page--variant-comparison" data-page={pageNumber}>
      <PageOrnament />
      <div className="parchment-page__scroll">
        <header className="parchment-page__header">
          <p className="parchment-page__collection">BÖLGESEL VARYANTLAR</p>
          <h2>Karşılaştırmalı izler</h2>
          <p className="parchment-page__location">Bağlantılı anlatı kayıtları, kendi bölgeleri ve kaynaklarıyla ayrı kalır.</p>
        </header>
        <section aria-label="Bölgesel varyant kayıtları" className="variant-comparison">
          {records.map((record) => {
            const isCurrent = record.id === currentRecordId;
            return (
              <article className={`variant-card ${isCurrent ? 'is-current' : ''}`} key={record.id}>
                <div className="variant-card-heading">
                  <div><h3>{record.name}</h3><p>{record.geo.label} · {record.location}</p></div>
                  <span>{record.narrativeType}</span>
                </div>
                <p className="variant-card-confidence">Güven: {record.confidence}</p>
                <ul className="variant-motifs">{record.motifs.map((motif) => <li key={motif}>{motif}</li>)}</ul>
                <button
                  aria-label={isCurrent ? `Açık kayıt: ${record.name}` : `Haritada aç: ${record.name}`}
                  className="variant-jump"
                  data-variant-id={record.id}
                  disabled={isCurrent}
                  onClick={() => onSelectVariant(record)}
                  type="button"
                >
                  {isCurrent ? 'Açık kayıt' : 'Haritada aç'} <span aria-hidden="true">↗</span>
                </button>
              </article>
            );
          })}
        </section>
      </div>
      <span aria-hidden="true" className="parchment-page__folio-number">{String(pageNumber + 1).padStart(2, '0')}</span>
    </article>
  );
}

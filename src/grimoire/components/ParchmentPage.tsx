import type { FolklorRecord } from '../../types/folklore';
import { PageOrnament } from './PageOrnament';

export type ParchmentPageKind = 'opening' | 'illustration' | 'continuation';

interface ParchmentPageProps {
  record: FolklorRecord;
  kind: ParchmentPageKind;
  text?: string;
}

export function ParchmentPage({ record, kind, text = '' }: ParchmentPageProps) {
  const isOpening = kind === 'opening';

  return (
    <article
      aria-label={`${record.name} · ${isOpening ? record.location : kind === 'illustration' ? 'illüstrasyon sayfası' : 'anlatı sayfası'}`}
      className={`book-page book-page--${kind}`}
      data-art-slot={kind === 'illustration' ? 'reserved' : undefined}
      lang="tr"
    >
      <PageOrnament />
      {kind === 'illustration' ? (
        <div aria-hidden="true" className="book-page__art-slot" />
      ) : (
        <>
          {isOpening && (
            <header className="book-page__header">
              <p className="book-page__eyebrow">Anadolu’dan tekinsiz kayıtlar</p>
              <h2>{record.name}</h2>
              <p className="book-page__location">{record.location}</p>
            </header>
          )}
          <div className={`book-page__story-wrap${isOpening ? ' book-page__story-wrap--opening' : ' book-page__story-wrap--continuation'}`}>
            <p className="book-page__story">{text}</p>
          </div>
        </>
      )}
    </article>
  );
}

import { ArrowUpRight, X } from 'lucide-react';
import type { Ref } from 'react';
import type { FolklorRecord } from '../../types/folklore';

interface ArchiveSheetProps {
  activeMotif?: string | null;
  onClose: () => void;
  onSelectMotif?: (motif: string | null) => void;
  panelRef?: Ref<HTMLElement>;
  record: FolklorRecord;
}

function cleanEditorialMarkup(value: string): string {
  return value.replace(/\*\*/gu, '').replace(/\s*\[\d+\](?=\s|$)/gu, '').trim();
}

export function ArchiveSheet({ activeMotif = null, onClose, onSelectMotif, panelRef, record }: ArchiveSheetProps) {
  return (
    <>
      <button aria-label="Arşiv fişini kapat" className="book-archive-backdrop" onClick={onClose} type="button" />
      <aside aria-labelledby="book-archive-title" className="book-archive-sheet" data-testid="book-archive-sheet" ref={panelRef} tabIndex={-1}>
        <header className="book-archive-sheet__header">
          <div>
            <p className="book-archive-sheet__eyebrow">Kaynak ve kayıt bilgisi</p>
            <h2 id="book-archive-title">Arşiv fişi</h2>
          </div>
          <button aria-label="Arşiv fişini kapat" className="book-archive-sheet__close" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="book-archive-sheet__body">
          <p className="book-archive-sheet__record-name">{record.name}</p>
          <p className="book-archive-sheet__location">{record.location}</p>

          <section aria-labelledby="book-archive-type">
            <h3 id="book-archive-type">Anlatı kaydı</h3>
            <p>{cleanEditorialMarkup(record.narrativeTypeRaw)}</p>
          </section>

          <section aria-labelledby="book-archive-confidence">
            <h3 id="book-archive-confidence">Güven ve kaynak değerlendirmesi</h3>
            <p className="book-archive-sheet__confidence">{cleanEditorialMarkup(record.confidenceRaw)}</p>
          </section>

          <section aria-labelledby="book-archive-motifs">
            <h3 id="book-archive-motifs">Kayıt motifleri</h3>
            <ul className="book-archive-sheet__motifs">
              {record.motifs.map((motif) => {
                const selected = activeMotif === motif;
                return (
                  <li key={motif}>
                    <button
                      aria-pressed={selected}
                      className={selected ? 'is-selected' : undefined}
                      onClick={() => onSelectMotif?.(selected ? null : motif)}
                      type="button"
                    >
                      {motif}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="book-archive-sheet__hint">Bir motife dokunarak haritada izini sür.</p>
          </section>

          <section aria-labelledby="book-archive-sources">
            <h3 id="book-archive-sources">Kaynaklar</h3>
            <ol className="book-archive-sheet__sources">
              {record.sources.map((source) => (
                <li key={`${source.index}:${source.url}`}>
                  <a href={source.url} rel="noreferrer" target="_blank">
                    <span>{source.label}</span>
                    <ArrowUpRight aria-hidden="true" size={14} />
                  </a>
                </li>
              ))}
            </ol>
          </section>

          <p className="book-archive-sheet__precision">
            Konum kaydı: {record.geo.precision === 'place' ? 'yer düzeyinde' : 'bölge düzeyinde'} · {record.geo.label}
          </p>
        </div>
      </aside>
    </>
  );
}

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Bookmark, BookOpen, ExternalLink, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FolklorRecord } from '../types/folklore';
import { LivingArtwork } from './LivingArtwork';

interface GrimoireProps {
  record: FolklorRecord;
  folioNumber?: number;
  favorite: boolean;
  records?: readonly FolklorRecord[];
  motifFilter?: string | null;
  onClose: () => void;
  onToggleFavorite: () => void;
  onSelectRecord?: (record: FolklorRecord) => void;
  onSelectMotif?: (motif: string | null) => void;
}

export function Grimoire({ record, folioNumber = 1, favorite, records = [], motifFilter = null, onClose, onToggleFavorite, onSelectRecord, onSelectMotif }: GrimoireProps) {
  const [page, setPage] = useState(0);
  const reducedMotion = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  const shellRef = useRef<HTMLElement>(null);
  const touchStart = useRef<number | null>(null);
  const relatedRecords = record.variantOf
    ? records.filter((item) => item.id !== record.id && item.variantOf === record.variantOf)
    : [];
  const pageCount = relatedRecords.length > 0 ? 3 : 2;
  const lastPage = pageCount - 1;
  const onCloseRef = useRef(onClose);
  const lastPageRef = useRef(lastPage);
  onCloseRef.current = onClose;
  lastPageRef.current = lastPage;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPage((current) => Math.min(lastPageRef.current, current + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPage((current) => Math.max(0, current - 1));
      } else if (event.key === 'Tab') {
        const focusable = shellRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => {
      window.removeEventListener('keydown', handleKeys);
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={shellRef} className="grimoire-shell" role="dialog" aria-modal="true" aria-labelledby="grimoire-title">
        <div className="book-topline">
          <div className="book-kicker"><BookOpen size={15} /> <span>ANADOLU’NUN TEKİNSİZ HARİTASI</span></div>
          <div className="book-actions">
            <button className={`icon-button ${favorite ? 'is-favorite' : ''}`} aria-label={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'} onClick={onToggleFavorite}>
              <Bookmark size={17} fill={favorite ? 'currentColor' : 'none'} />
            </button>
            <button ref={closeRef} className="icon-button" aria-label="Kapat" onClick={onClose}><X size={19} /></button>
          </div>
        </div>

        <div
          className="book-stage"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('button, a')) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const inBottomCorner = event.clientY >= bounds.bottom - 76;
            if (!inBottomCorner) return;
            if (event.clientX <= bounds.left + 72) setPage((current) => Math.max(0, current - 1));
            else if (event.clientX >= bounds.right - 72) setPage((current) => Math.min(lastPage, current + 1));
          }}
          onPointerDown={(event) => { touchStart.current = event.clientX; }}
          onPointerUp={(event) => {
            if (touchStart.current === null) return;
            const travel = event.clientX - touchStart.current;
            if (travel < -42) setPage((current) => Math.min(lastPage, current + 1));
            if (travel > 42) setPage((current) => Math.max(0, current - 1));
            touchStart.current = null;
          }}
        >
          <div className="book-spine" aria-hidden="true" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={`${record.id}-${page}`}
              data-page={page}
              className="paper-page"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0.4, rotateY: page === 0 ? -9 : 9, x: page === 0 ? -16 : 16 }}
              animate={{ opacity: 1, rotateY: 0, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0.3, rotateY: page === 0 ? 8 : -8, x: page === 0 ? 16 : -16 }}
              transition={{ duration: reducedMotion ? 0.12 : 0.38, ease: [0.2, 0.72, 0.2, 1] }}
            >
              <div className="page-content">
                {page === 0 ? (
                  <>
                    <div className="folio-line"><span>{record.location}</span><span>FOLYO {String(folioNumber).padStart(2, '0')}</span></div>
                    <h2 id="grimoire-title">{record.name}</h2>
                    <div className="record-tags"><span>{record.narrativeType}</span><span className={record.lowConfidence || record.confidence === 'Düşük' ? 'tag-low' : ''}>{record.confidence}</span></div>
                    <LivingArtwork record={record} className="grimoire-art" />
                    <p className="record-narrative">{record.summary}</p>
                    {record.variantOf && <p className="variant-note">Bu kayıt, derlemede ayrı tutulan bir varyant ilişkisinde yer alır.</p>}
                  </>
                ) : page === 1 ? (
                  <>
                    <div className="folio-line"><span>İZLER VE KAYNAKLAR</span><span>{record.geo.precision === 'region' ? 'YAKLAŞIK BÖLGE' : 'YER KAYDI'}</span></div>
                    <h2 id="grimoire-title">Anlatının izleri</h2>
                    <div className="page-columns">
                      <div>
                        <h3>Motifler</h3>
                        <ul className="motif-list">{record.motifs.map((motif) => (
                          <li key={motif}>
                            <button
                              className={`motif-button ${motifFilter === motif ? 'is-active' : ''}`}
                              type="button"
                              data-motif-button
                              aria-pressed={motifFilter === motif}
                              onClick={() => onSelectMotif?.(motifFilter === motif ? null : motif)}
                            >{motif}</button>
                          </li>
                        ))}</ul>
                        <h3>Konum</h3>
                        <p className="location-note"><strong>{record.geo.label}</strong><br />{record.location}<br /><span>{record.geo.precision === 'region' ? 'Bu işaret bölgeyi yaklaşık gösterir.' : 'İşaret, kaynakta adı geçen yeri gösterir.'}</span></p>
                      </div>
                      <div className="source-column">
                        <h3>Güven notu</h3>
                        <p className="confidence-note">{record.confidenceRaw}</p>
                        <h3>Kaynaklar</h3>
                        {record.sources.map((source) => <a className="source-link" key={`${source.index}-${source.url}`} href={source.url} target="_blank" rel="noreferrer">{source.label} · {source.url.replace(/^https?:\/\//u, '')} <ExternalLink size={13} /></a>)}
                      </div>
                    </div>
                    <LivingArtwork record={record} className="grimoire-art grimoire-art-small" />
                  </>
                ) : (
                  <>
                    <div className="folio-line"><span>BÖLGESEL VARYANTLAR</span><span>{relatedRecords.length + 1} AYRI KAYIT</span></div>
                    <h2 id="grimoire-title">Karşılaştırmalı izler</h2>
                    <LivingArtwork record={record} className="grimoire-art" />
                    <div className="variant-comparison" aria-label="Bölgesel varyant kayıtları">
                      {[record, ...relatedRecords].map((variant) => (
                        <article className={`variant-card ${variant.id === record.id ? 'is-current' : ''}`} key={variant.id}>
                          <div className="variant-card-heading">
                            <div><h3>{variant.name}</h3><p>{variant.geo.label} · {variant.location}</p></div>
                            <span>{variant.narrativeType}</span>
                          </div>
                          <p className="variant-card-confidence">Güven: {variant.confidence}</p>
                          <ul className="variant-motifs">{variant.motifs.map((motif) => <li key={motif}>{motif}</li>)}</ul>
                          <button className="variant-jump" type="button" data-variant-id={variant.id} disabled={variant.id === record.id} onClick={() => onSelectRecord?.(variant)}>
                            {variant.id === record.id ? 'Açık kayıt' : 'Haritada aç'} <ArrowRight size={13} />
                          </button>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </motion.article>
          </AnimatePresence>
        </div>

        <footer className="book-footer">
          <button className="page-turn" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} aria-label="Önceki sayfa"><ArrowLeft size={16} /><span>Önceki</span></button>
          <span className="page-indicator">{page + 1} <i /> {pageCount}</span>
          <button className="page-turn" onClick={() => setPage((current) => Math.min(lastPage, current + 1))} disabled={page === lastPage} aria-label="Sonraki sayfa"><span>Sonraki</span><ArrowRight size={16} /></button>
        </footer>
      </section>
    </div>
  );
}

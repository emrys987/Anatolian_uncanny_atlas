import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react';
import type { ElementGroup } from '../elementGroups';
import type { FolklorRecord } from '../../types/folklore';
import { getGrimoireContent } from '../content';
import { ArchiveSheet } from './ArchiveSheet';
import { PageTurn } from './PageTurn';
import { ParchmentPage } from './ParchmentPage';

interface GrimoireStageProps {
  group: ElementGroup;
  onClose: () => void;
  onStoryChange?: (record: FolklorRecord) => void;
  activeMotif?: string | null;
  onSelectMotif?: (motif: string | null) => void;
}

export function GrimoireStage({ group, onClose, onStoryChange, activeMotif = null, onSelectMotif }: GrimoireStageProps) {
  const [storyIndex, setStoryIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const archiveButtonRef = useRef<HTMLButtonElement>(null);
  const archivePanelRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const currentStory = group.stories[storyIndex];
  const currentRecord = currentStory?.record;
  const content = useMemo(() => currentRecord ? getGrimoireContent(currentRecord) : null, [currentRecord]);
  const pages = useMemo(() => {
    if (!currentRecord || !content) return [];
    return [
      <ParchmentPage key={`${currentRecord.id}:opening`} kind="opening" record={currentRecord} text={content.opening} />,
      <ParchmentPage key={`${currentRecord.id}:illustration`} kind="illustration" record={currentRecord} />,
      ...content.continuationPages.map((text, index) => (
        <ParchmentPage key={`${currentRecord.id}:narrative-${index}`} kind="continuation" record={currentRecord} text={text} />
      )),
    ];
  }, [content, currentRecord]);

  useLayoutEffect(() => {
    setStoryIndex(0);
    setPageIndex(0);
    setArchiveOpen(false);
  }, [group.elementId]);

  const turnPage = useCallback((_direction: 'previous' | 'next', nextIndex: number) => {
    setPageIndex(nextIndex);
  }, []);

  const selectStory = useCallback((nextIndex: number) => {
    setStoryIndex(Math.min(Math.max(nextIndex, 0), group.stories.length - 1));
    setPageIndex(0);
    setArchiveOpen(false);
  }, [group.stories.length]);

  const closeArchive = useCallback(() => {
    setArchiveOpen(false);
    window.requestAnimationFrame(() => archiveButtonRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });

    const trapFocusAndClose = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (archiveOpen) closeArchive();
        else onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        closeButtonRef.current?.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', trapFocusAndClose);
    return () => {
      window.removeEventListener('keydown', trapFocusAndClose);
      document.body.style.overflow = previousOverflow;
    };
  }, [archiveOpen, closeArchive, onClose]);

  useEffect(() => {
    if (currentRecord) onStoryChange?.(currentRecord);
  }, [currentRecord, onStoryChange]);

  useEffect(() => {
    if (archiveOpen) archivePanelRef.current?.focus({ preventScroll: true });
  }, [archiveOpen]);

  if (!currentRecord || !content) return null;

  return (
    <motion.section
      aria-label={`${currentRecord.name} kitabı`}
      aria-modal="true"
      className="grimoire-stage"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      ref={dialogRef}
      role="dialog"
      transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: 'easeOut' }}
    >
      <div aria-hidden="true" className="grimoire-stage__atmosphere" />
      <header className="grimoire-stage__toolbar">
        <button aria-label="Bölgeye dön" className="stage-back" onClick={onClose} ref={closeButtonRef} type="button">
          <ArrowLeft aria-hidden="true" size={17} strokeWidth={1.6} />
          <span>Bölgeye dön</span>
        </button>

        {group.stories.length > 1 ? (
          <nav aria-label="Aynı konumdaki kayıtlar" className="grimoire-stage__record-controls">
            <button
              aria-label="Önceki kayıt"
              data-record-control="previous"
              disabled={storyIndex === 0}
              onClick={() => selectStory(storyIndex - 1)}
              type="button"
            >
              <ArrowLeft aria-hidden="true" size={14} />
            </button>
            <span aria-live="polite">{storyIndex + 1} / {group.stories.length}</span>
            <button
              aria-label="Sonraki kayıt"
              data-record-control="next"
              disabled={storyIndex >= group.stories.length - 1}
              onClick={() => selectStory(storyIndex + 1)}
              type="button"
            >
              <ArrowRight aria-hidden="true" size={14} />
            </button>
          </nav>
        ) : <span aria-hidden="true" className="grimoire-stage__record-controls-placeholder" />}

        <div className="grimoire-stage__toolbar-actions">
          <button
            aria-expanded={archiveOpen}
            aria-label="Arşiv fişini aç"
            className="stage-archive"
            onClick={() => setArchiveOpen(true)}
            ref={archiveButtonRef}
            type="button"
          >
            <BookOpen aria-hidden="true" size={16} />
            <span>Arşiv fişi</span>
          </button>
          <button aria-label="Okumayı kapat" className="stage-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={19} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <main className="grimoire-stage__book">
        <PageTurn
          keyboardEnabled={!archiveOpen}
          pageIndex={pageIndex}
          pageKey={`${group.elementId}:${currentRecord.id}`}
          pages={pages}
          onTurn={turnPage}
        />
      </main>

      {archiveOpen && (
        <ArchiveSheet
          activeMotif={activeMotif}
          onClose={closeArchive}
          onSelectMotif={onSelectMotif}
          panelRef={archivePanelRef}
          record={currentRecord}
        />
      )}
    </motion.section>
  );
}

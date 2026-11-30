import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, X } from 'lucide-react';
import type { ElementGroup } from '../elementGroups';
import { PageTurn, type PageDirection } from './PageTurn';
import { ParchmentPage } from './ParchmentPage';

interface GrimoireStageProps {
  group: ElementGroup;
  onClose: () => void;
}

export function GrimoireStage({ group, onClose }: GrimoireStageProps) {
  const [storyIndex, setStoryIndex] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const currentStory = group.stories[storyIndex];
  const currentRecord = currentStory?.record;
  const storyCount = group.stories.length;

  const turnStory = useCallback((direction: PageDirection) => {
    setStoryIndex((current) => {
      const next = direction === 'next' ? current + 1 : current - 1;
      return Math.min(Math.max(next, 0), storyCount - 1);
    });
  }, [storyCount]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });

    const trapFocusAndClose = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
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
  }, [onClose]);

  if (!currentRecord) return null;

  const page = (index: number, decorative = false) => {
    const story = group.stories[index];
    if (!story) return undefined;
    return (
      <ParchmentPage
        decorative={decorative}
        group={group}
        key={story.record.id}
        record={story.record}
        storyCount={storyCount}
        storyNumber={index + 1}
      />
    );
  };

  const status = `${group.name} · hikâye ${storyIndex + 1} / ${storyCount}`;
  const initialOpacity = prefersReducedMotion ? 1 : 0;

  return (
    <motion.section
      aria-label={`${group.name} grimoire sayfası`}
      aria-modal="true"
      className="grimoire-stage"
      initial={{ opacity: initialOpacity }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      ref={dialogRef}
      role="dialog"
      transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: 'easeOut' }}
    >
        <div aria-hidden="true" className="grimoire-stage__atmosphere" />
        <header className="grimoire-stage__toolbar">
          <button aria-label="Bölgeye dön" className="stage-back" onClick={onClose} ref={closeButtonRef} type="button">
            <ArrowLeft aria-hidden="true" size={17} strokeWidth={1.6} />
            <span>Bölgeye dön</span>
          </button>
          <p className="grimoire-stage__status" aria-live="polite">{status}</p>
          <button aria-label="Okumayı kapat" className="stage-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={19} strokeWidth={1.5} />
          </button>
        </header>

        <div className="grimoire-stage__book">
          <div className="grimoire-stage__book-label">
            <span>{group.name}</span>
            <span aria-hidden="true" className="grimoire-stage__book-rule" />
            <span>{currentRecord.name}</span>
          </div>
          <PageTurn
            currentPage={page(storyIndex)}
            currentLeafPage={page(storyIndex, true)}
            nextPage={storyIndex + 1 < storyCount ? page(storyIndex + 1, true) : undefined}
            onFinish={onClose}
            onTurn={turnStory}
            pageKey={currentRecord.id}
            previousPage={storyIndex > 0 ? page(storyIndex - 1, true) : undefined}
          />
        </div>

        <footer className="grimoire-stage__hint" aria-hidden="true">
          <span>← / →</span>
          <span>sayfa çevirmek için</span>
          <span className="grimoire-stage__hint-seal">✧</span>
          <span>ESC</span>
          <span>geri dönmek için</span>
        </footer>
    </motion.section>
  );
}

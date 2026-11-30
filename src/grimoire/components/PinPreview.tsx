import { ArrowRight, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ElementGroup } from '../elementGroups';
import { portraitAssetPathForRecord } from '../../data/portraitAssets';
import { PortraitArtwork } from './PortraitArtwork';

interface PinPreviewProps {
  group: ElementGroup;
  onClose: () => void;
  onContinue: () => void;
}

export function PinPreview({ group, onClose, onContinue }: PinPreviewProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const record = group.stories[0]?.record;
  const [portraitLoaded, setPortraitLoaded] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    continueRef.current?.focus({ preventScroll: true });

    const trapFocusAndClose = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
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

  useEffect(() => {
    setPortraitLoaded(false);
    setPortraitFailed(false);
  }, [record?.id]);

  if (!record) return null;

  const portraitUrl = portraitAssetPathForRecord(record.id);
  const portraitHasImage = Boolean(portraitUrl) && portraitLoaded && !portraitFailed;

  return (
    <div className="pin-preview-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        aria-label={`${group.name} varlık ön izlemesi`}
        aria-modal="true"
        className="pin-preview"
        ref={dialogRef}
        role="dialog"
      >
        <button aria-label="Ön izlemeyi kapat" className="pin-preview__close" onClick={onClose} type="button">
          <X aria-hidden="true" size={19} strokeWidth={1.5} />
        </button>
        <div
          className={`pin-preview__portrait${portraitHasImage ? ' has-image' : ''}`}
          role="img"
          aria-label={portraitHasImage ? `${group.name} için gümüş kalem portresi` : `${group.name} için portre hazırlanıyor`}
        >
          {portraitUrl && !portraitFailed ? (
            <PortraitArtwork
              className="pin-preview__portrait-image"
              onError={() => setPortraitFailed(true)}
              onLoad={() => setPortraitLoaded(true)}
              recordId={record.id}
            />
          ) : null}
          {!portraitHasImage ? (
            <>
              <UserRound aria-hidden="true" size={72} strokeWidth={0.8} />
            </>
          ) : null}
        </div>
        <h2>{group.name}</h2>
        <p className="pin-preview__location">{record.location}</p>
        <button className="pin-preview__continue" onClick={onContinue} ref={continueRef} type="button">
          <span>Kitabı aç</span>
          <ArrowRight aria-hidden="true" size={16} strokeWidth={1.7} />
        </button>
      </section>
    </div>
  );
}

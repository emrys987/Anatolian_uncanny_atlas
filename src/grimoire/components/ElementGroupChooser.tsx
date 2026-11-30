import { useEffect, useRef } from 'react';
import type { ElementGroup } from '../elementGroups';

interface ElementGroupChooserProps {
  groups: readonly ElementGroup[];
  onChoose: (group: ElementGroup) => void;
  onClose: () => void;
}

export function ElementGroupChooser({ groups, onChoose, onClose }: ElementGroupChooserProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const firstChoiceRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstChoiceRef.current?.focus({ preventScroll: true });
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [onClose]);

  return (
    <div
      className="element-group-chooser-scrim"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        aria-label="Bu konumdaki anlatı grupları"
        className="element-group-chooser"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
      >
        <header className="element-group-chooser__header">
          <div>
            <h2>Bir anlatı seç</h2>
          </div>
          <button aria-label="Seçimi kapat" className="element-group-chooser__close" onClick={onClose} type="button">×</button>
        </header>
        <ul>
          {groups.map((group, index) => (
            <li key={group.elementId}>
              <button
                data-element-group={group.elementId}
                onClick={() => onChoose(group)}
                ref={index === 0 ? firstChoiceRef : undefined}
                type="button"
              >
                <span className="element-group-chooser__choice">
                  <span>{group.name}</span>
                  <small>{group.stories[0]?.record.location}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

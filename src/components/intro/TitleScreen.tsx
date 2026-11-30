import { motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface TitleScreenProps {
  onReveal: () => void;
  onComplete: () => void;
}

export function TitleScreen({ onReveal, onComplete }: TitleScreenProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const startButton = useRef<HTMLButtonElement>(null);
  const didStart = useRef(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    startButton.current?.focus();
  }, []);

  useEffect(() => {
    if (!leaving || reducedMotion) return;
    const timeout = window.setTimeout(onComplete, 500);
    return () => window.clearTimeout(timeout);
  }, [leaving, onComplete, reducedMotion]);

  const begin = useCallback(() => {
    if (didStart.current) return;
    didStart.current = true;
    onReveal();
    if (reducedMotion) {
      onComplete();
      return;
    }
    setLeaving(true);
  }, [onComplete, onReveal, reducedMotion]);

  const keepFocusInside = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    startButton.current?.focus();
  };

  return (
    <motion.div
      className={`title-screen ${leaving ? 'is-leaving' : ''} ${reducedMotion ? 'is-reduced-motion' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="title-screen-heading"
      onKeyDown={keepFocusInside}
      initial={{ opacity: 1 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.48, ease: 'easeOut' }}
    >
      <div className="title-screen-glass" aria-hidden="true" />
      <div className="title-screen-content">
        <p className="title-screen-kicker">ANADOLU’NUN TEKİNSİZ HARİTASI</p>
        <h1 id="title-screen-heading">Anadolu Tekinsiz Hikayeler Haritası</h1>
        <div className="title-screen-ornament" aria-hidden="true"><span /><i>✦</i><span /></div>
      </div>
      <div className="title-screen-action">
        <button ref={startButton} className="title-screen-button" type="button" onClick={begin}>
          Keşfe Başla
        </button>
      </div>
    </motion.div>
  );
}

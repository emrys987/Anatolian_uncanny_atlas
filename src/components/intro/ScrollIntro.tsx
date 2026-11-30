import { motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { InkOutline } from './InkOutline';

export function ScrollIntro({ onReveal, onComplete }: { onReveal: () => void; onComplete: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const didReveal = useRef(false);
  const reveal = useCallback(() => {
    if (didReveal.current) return;
    didReveal.current = true;
    onReveal();
  }, [onReveal]);
  const finish = useCallback(() => {
    if (!leaving) { reveal(); setLeaving(true); }
  }, [leaving, reveal]);
  useEffect(() => {
    if (leaving) {
      const timeout = window.setTimeout(onComplete, 600);
      return () => window.clearTimeout(timeout);
    }
    const revealTimer = window.setTimeout(reveal, 2300);
    const timer = window.setTimeout(finish, 4600);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Space') { event.preventDefault(); finish(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.clearTimeout(revealTimer); window.clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [leaving, onComplete, reveal, finish]);
  return <motion.div className={`scroll-intro ${leaving ? 'is-leaving' : ''}`} role="presentation" onPointerDown={finish} initial={{ opacity: 1 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: .6 }}>
    <div className="scroll-vignette" />
    <div className="parchment-scroll" aria-hidden="true">
      <div className="scroll-roll scroll-roll-top" />
      <div className="scroll-paper"><InkOutline /></div>
      <div className="scroll-roll scroll-roll-bottom" />
      <motion.div className="scroll-seal" animate={{ opacity: [1, 1, 0], scale: [1, 1, .4] }} transition={{ times: [0, .35, .43], duration: 4.4 }} />
    </div>
    <button className="intro-skip" onPointerDown={(event) => event.stopPropagation()} onClick={finish}>Atla</button>
  </motion.div>;
}

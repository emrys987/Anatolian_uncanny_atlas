import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import type { ReactNode } from 'react';
import { ManuscriptOrnament } from '../art/ornaments';

export type PageDirection = 'previous' | 'next';

interface PageTurnProps {
  pageKey: string;
  currentPage: ReactNode;
  currentLeafPage?: ReactNode;
  previousPage?: ReactNode;
  nextPage?: ReactNode;
  onTurn: (direction: PageDirection) => void;
  onFinish: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function PageTurn({ pageKey, currentPage, currentLeafPage, previousPage, nextPage, onTurn, onFinish }: PageTurnProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef(1);
  const isTurningRef = useRef(false);
  const [pageWidth, setPageWidth] = useState(1);
  const [activeDirection, setActiveDirection] = useState<PageDirection>(nextPage ? 'next' : 'previous');
  const [isTurning, setIsTurning] = useState(false);
  const nextDragX = useMotionValue(0);
  const previousDragX = useMotionValue(0);
  const prefersReducedMotion = useReducedMotion();
  const hasPrevious = Boolean(previousPage);
  const hasNext = Boolean(nextPage);
  const targetPage = activeDirection === 'next' ? nextPage ?? previousPage : previousPage ?? nextPage;
  const underlayPage = targetPage ?? currentLeafPage ?? currentPage;

  const rotateY = useTransform(() => {
    const dragX = activeDirection === 'next' ? nextDragX.get() : previousDragX.get();
    const progress = Math.min(Math.abs(dragX) / Math.max(pageWidth, 1), 1);
    return activeDirection === 'next' ? -progress * 180 : progress * 180;
  });
  const shadowOpacity = useTransform(() => {
    const dragX = activeDirection === 'next' ? nextDragX.get() : previousDragX.get();
    return Math.min(Math.abs(dragX) / Math.max(pageWidth, 1), 1) * 0.52;
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const updateWidth = () => {
      const nextWidth = Math.max(1, frame.getBoundingClientRect().width);
      widthRef.current = nextWidth;
      setPageWidth(nextWidth);
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    nextDragX.set(0);
    previousDragX.set(0);
    setActiveDirection(nextPage ? 'next' : 'previous');
    isTurningRef.current = false;
    setIsTurning(false);
  }, [pageKey, nextPage, previousPage, nextDragX, previousDragX]);

  const snapBack = useCallback((direction: PageDirection, velocity = 0) => {
    const dragX = direction === 'next' ? nextDragX : previousDragX;
    void animate(dragX, 0, {
      type: 'spring',
      stiffness: 420,
      damping: 34,
      velocity,
    }).then(() => {
      setActiveDirection(nextPage ? 'next' : 'previous');
    });
  }, [nextDragX, nextPage, previousDragX]);

  const turn = useCallback((direction: PageDirection, velocity = 0) => {
    const canTurn = direction === 'next' ? hasNext : hasPrevious;
    if (!canTurn || isTurningRef.current) return;

    if (prefersReducedMotion) {
      onTurn(direction);
      return;
    }

    isTurningRef.current = true;
    setIsTurning(true);
    setActiveDirection(direction);
    const dragX = direction === 'next' ? nextDragX : previousDragX;
    const distance = Math.max(widthRef.current, 320);
    const target = direction === 'next' ? -distance : distance;

    void animate(dragX, target, {
      type: 'spring',
      stiffness: 210,
      damping: 28,
      mass: 0.8,
      velocity,
    }).then(() => onTurn(direction));
  }, [hasNext, hasPrevious, nextDragX, onTurn, prefersReducedMotion, previousDragX]);

  useEffect(() => {
    const handleKeyboardTurn = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isEditableTarget(event.target)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (hasNext) turn('next');
        else onFinish();
      } else if (event.key === 'ArrowLeft' && hasPrevious) {
        event.preventDefault();
        turn('previous');
      }
    };

    window.addEventListener('keydown', handleKeyboardTurn);
    return () => window.removeEventListener('keydown', handleKeyboardTurn);
  }, [hasNext, hasPrevious, onFinish, turn]);

  const handleDragStart = (direction: PageDirection) => {
    setActiveDirection(direction);
  };

  const handleDragEnd = (
    direction: PageDirection,
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: { offset: { x: number }; velocity: { x: number } },
  ) => {
    const canTurn = direction === 'next' ? hasNext : hasPrevious;
    const width = Math.max(widthRef.current, 320);
    const sameDirectionVelocity = direction === 'next' ? info.velocity.x < -550 : info.velocity.x > 550;
    const distancePassed = direction === 'next' ? info.offset.x <= -width * 0.2 : info.offset.x >= width * 0.2;
    const committed = distancePassed || sameDirectionVelocity;

    if (canTurn && committed) turn(direction, info.velocity.x);
    else snapBack(direction, info.velocity.x);
  };

  const dragRail = (direction: PageDirection) => {
    const isNext = direction === 'next';
    return (
      <motion.div
        aria-hidden="true"
        className={`page-turn__gesture-rail page-turn__gesture-rail--${direction}`}
        data-drag-edge={direction}
        drag="x"
        dragConstraints={{
          left: isNext && hasNext ? -Math.max(pageWidth, 1) : 0,
          right: !isNext && hasPrevious ? Math.max(pageWidth, 1) : 0,
        }}
        dragDirectionLock
        dragElastic={0.04}
        dragMomentum={false}
        onDragEnd={(event, info) => handleDragEnd(direction, event, info)}
        onDragStart={() => handleDragStart(direction)}
        key={direction}
        style={{ x: isNext ? nextDragX : previousDragX }}
        whileDrag={{ cursor: 'grabbing' }}
      />
    );
  };

  return (
    <div className="page-turn">
      <div className="page-turn__sheet" ref={frameRef}>
        <div aria-hidden="true" className="page-turn__underlay" inert>{underlayPage}</div>
        <div className="page-turn__accessible-current">{currentPage}</div>
        <motion.div
          aria-hidden="true"
          className={`page-turn__leaf page-turn__leaf--${activeDirection}`}
          style={{ rotateY, transformOrigin: activeDirection === 'next' ? 'left center' : 'right center' }}
        >
          <div className="page-turn__face page-turn__face--front">{currentLeafPage ?? currentPage}</div>
          <div className="page-turn__face page-turn__face--back">
            <div aria-hidden="true" className="page-turn__verso">
              <ManuscriptOrnament className="page-turn__verso-seal" variant="seal" />
              <span>folio</span>
            </div>
          </div>
        </motion.div>
        <motion.div
          aria-hidden="true"
          className={`page-turn__spine-shadow page-turn__spine-shadow--${activeDirection}`}
          style={{ opacity: shadowOpacity }}
        />
        {dragRail('previous')}
        {dragRail('next')}
      </div>

      <div className="page-turn__controls" aria-label="Hikâye sayfaları" role="group">
        <button
          aria-label="Önceki hikâye"
          className="page-turn__control page-turn__control--previous"
          disabled={!hasPrevious || isTurning}
          onClick={() => turn('previous')}
          type="button"
        >
          <span aria-hidden="true">←</span>
          <span className="page-turn__control-label">Önceki</span>
        </button>
        {hasNext ? (
          <button
            aria-label="Sonraki hikâye"
            className="page-turn__control page-turn__control--next"
            disabled={isTurning}
            onClick={() => turn('next')}
            type="button"
          >
            <span className="page-turn__control-label">Sonraki</span>
            <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button className="page-turn__finish" onClick={onFinish} type="button">
            Bölgeye dön <span aria-hidden="true">↗</span>
          </button>
        )}
      </div>
    </div>
  );
}

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AnimationPlaybackControls } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export type PageDirection = 'previous' | 'next';

interface PageTurnProps {
  pageKey: string;
  pages: readonly ReactNode[];
  pageIndex: number;
  onTurn: (direction: PageDirection, pageIndex: number) => void;
  keyboardEnabled?: boolean;
}

interface TurnState {
  direction: PageDirection;
  sourceIndex: number;
  targetIndex: number;
  phase: 'dragging' | 'turning' | 'committing';
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function readSinglePageMode(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 680px)').matches;
}

function clampProgress(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function BlankPage() {
  return <div aria-hidden="true" className="book-page book-page--blank" data-page-empty="true" />;
}

export function PageTurn({ pageKey, pages, pageIndex, onTurn, keyboardEnabled = true }: PageTurnProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pageWidthRef = useRef(1);
  const generationRef = useRef(0);
  const animationRef = useRef<AnimationPlaybackControls | null>(null);
  const isTurningRef = useRef(false);
  const turnStateRef = useRef<TurnState | null>(null);
  const [pageWidth, setPageWidth] = useState(1);
  const [singlePage, setSinglePage] = useState(readSinglePageMode);
  const [turnState, setTurnState] = useState<TurnState | null>(null);
  const [isTurning, setIsTurning] = useState(false);
  const progress = useMotionValue(0);
  const nextDragX = useMotionValue(0);
  const previousDragX = useMotionValue(0);
  const prefersReducedMotion = useReducedMotion();
  const hasPrevious = pageIndex > 0;
  const hasNext = singlePage ? pageIndex < pages.length - 1 : pageIndex + 2 < pages.length;
  const leftPage = singlePage ? undefined : pageIndex > 0 ? pages[pageIndex - 1] : undefined;
  const rightPage = pages[pageIndex];
  const previousPage = singlePage ? pages[pageIndex - 1] : pageIndex >= 3 ? pages[pageIndex - 3] : undefined;
  const nextPage = singlePage ? pages[pageIndex + 1] : pages[pageIndex + 2];
  const direction = turnState?.direction ?? 'next';
  const sourceIndex = turnState?.sourceIndex ?? pageIndex;
  const targetIndex = turnState?.targetIndex ?? pageIndex;
  const turnFront = !turnState
    ? null
    : singlePage
      ? pages[sourceIndex]
      : direction === 'next'
        ? pages[sourceIndex]
        : pages[sourceIndex - 1];
  const turnBack = !turnState
    ? null
    : singlePage
      ? pages[targetIndex]
      : direction === 'next'
        ? pages[sourceIndex + 1]
        : pages[sourceIndex - 2];

  const rotateY = useTransform(progress, (value) => {
    if (prefersReducedMotion) return 0;
    const amount = clampProgress(value);
    return direction === 'next' ? -amount * 180 : amount * 180;
  });
  const foldOpacity = useTransform(progress, (value) => {
    if (prefersReducedMotion) return 0;
    return Math.sin(Math.PI * clampProgress(value)) * 0.7;
  });
  const foldScale = useTransform(progress, (value) => 0.72 + Math.sin(Math.PI * clampProgress(value)) * 0.36);
  const foldLeft = useTransform(() => {
    const amount = clampProgress(progress.get());
    if (singlePage) {
      return direction === 'next' ? `${(1 - amount) * 100}%` : `${amount * 100}%`;
    }
    return direction === 'next'
      ? `calc(${50 + amount * 50}% - 30px)`
      : `calc(${50 - amount * 50}% - 30px)`;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 680px)');
    const updateMode = () => setSinglePage(media.matches);
    updateMode();
    media.addEventListener?.('change', updateMode);
    return () => media.removeEventListener?.('change', updateMode);
  }, []);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const updateWidth = () => {
      const frameWidth = frame.getBoundingClientRect().width;
      const nextWidth = Math.max(1, frameWidth / (singlePage ? 1 : 2));
      pageWidthRef.current = nextWidth;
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
  }, [singlePage]);

  const clearTurn = useCallback(() => {
    turnStateRef.current = null;
    isTurningRef.current = false;
    setTurnState(null);
    setIsTurning(false);
    progress.set(0);
    nextDragX.set(0);
    previousDragX.set(0);
  }, [nextDragX, previousDragX, progress]);

  useLayoutEffect(() => {
    if (!turnStateRef.current) return;
    generationRef.current += 1;
    animationRef.current?.stop();
    animationRef.current = null;
    clearTurn();
  }, [clearTurn, singlePage]);

  useLayoutEffect(() => {
    if (turnState?.phase !== 'committing' || pageIndex !== turnState.targetIndex) return;
    clearTurn();
  }, [clearTurn, pageIndex, turnState]);

  useLayoutEffect(() => {
    generationRef.current += 1;
    animationRef.current?.stop();
    animationRef.current = null;
    turnStateRef.current = null;
    isTurningRef.current = false;
    progress.set(0);
    nextDragX.set(0);
    previousDragX.set(0);
    setTurnState(null);
    setIsTurning(false);
  }, [nextDragX, pageKey, previousDragX, progress]);

  const turnTarget = useCallback((nextDirection: PageDirection) => {
    if (singlePage) return pageIndex + (nextDirection === 'next' ? 1 : -1);
    return pageIndex + (nextDirection === 'next' ? 2 : -2);
  }, [pageIndex, singlePage]);

  const beginTurn = useCallback((nextDirection: PageDirection, phase: TurnState['phase']): TurnState => {
    const nextState: TurnState = {
      direction: nextDirection,
      sourceIndex: pageIndex,
      targetIndex: turnTarget(nextDirection),
      phase,
    };
    turnStateRef.current = nextState;
    setTurnState(nextState);
    isTurningRef.current = true;
    setIsTurning(true);
    return nextState;
  }, [pageIndex, turnTarget]);

  const commitTurn = useCallback((state: TurnState) => {
    const committingState: TurnState = { ...state, phase: 'committing' };
    turnStateRef.current = committingState;
    setTurnState(committingState);
    onTurn(state.direction, state.targetIndex);
  }, [onTurn]);

  const animateTurnToEnd = useCallback((state: TurnState, velocity = 0) => {
    if (prefersReducedMotion) {
      progress.set(0);
      nextDragX.set(0);
      previousDragX.set(0);
      turnStateRef.current = null;
      isTurningRef.current = false;
      setTurnState(null);
      setIsTurning(false);
      onTurn(state.direction, state.targetIndex);
      return;
    }

    const turningState: TurnState = { ...state, phase: 'turning' };
    turnStateRef.current = turningState;
    setTurnState(turningState);
    const generation = ++generationRef.current;
    const controls = animate(progress, 1, {
      type: 'spring',
      stiffness: 180,
      damping: 27,
      mass: 0.82,
      velocity,
    });
    animationRef.current = controls;
    void controls.then(() => {
      if (generation !== generationRef.current) return;
      animationRef.current = null;
      const completedState = turnStateRef.current;
      if (completedState) commitTurn(completedState);
    });
  }, [commitTurn, nextDragX, onTurn, prefersReducedMotion, previousDragX, progress]);

  const turn = useCallback((nextDirection: PageDirection) => {
    const canTurn = nextDirection === 'next' ? hasNext : hasPrevious;
    if (!canTurn || isTurningRef.current) return;
    const state = beginTurn(nextDirection, 'turning');
    progress.set(0);
    animateTurnToEnd(state);
  }, [animateTurnToEnd, beginTurn, hasNext, hasPrevious, progress]);

  const snapBack = useCallback((value: ReturnType<typeof useMotionValue<number>>, velocity: number) => {
    if (prefersReducedMotion) {
      clearTurn();
      return;
    }

    const generation = ++generationRef.current;
    const controls = animate(progress, 0, {
      type: 'spring',
      stiffness: 420,
      damping: 34,
      velocity,
    });
    animationRef.current = controls;
    void animate(value, 0, { type: 'spring', stiffness: 420, damping: 34 });
    void controls.then(() => {
      if (generation !== generationRef.current) return;
      animationRef.current = null;
      clearTurn();
    });
  }, [clearTurn, prefersReducedMotion, progress]);

  const handleDragEnd = useCallback((nextDirection: PageDirection, offsetX: number, velocityX: number) => {
    const canTurn = nextDirection === 'next' ? hasNext : hasPrevious;
    const dragX = nextDirection === 'next' ? nextDragX : previousDragX;
    const sameDirectionVelocity = nextDirection === 'next' ? velocityX < -520 : velocityX > 520;
    const distancePassed = nextDirection === 'next'
      ? offsetX <= -pageWidthRef.current * 0.22
      : offsetX >= pageWidthRef.current * 0.22;
    const activeTurn = turnStateRef.current;

    if (canTurn && activeTurn && (distancePassed || sameDirectionVelocity)) {
      dragX.set(0);
      const normalizedVelocity = nextDirection === 'next'
        ? Math.max(0, -velocityX / Math.max(pageWidthRef.current, 1))
        : Math.max(0, velocityX / Math.max(pageWidthRef.current, 1));
      animateTurnToEnd(activeTurn, normalizedVelocity);
    } else {
      const normalizedVelocity = nextDirection === 'next'
        ? velocityX / Math.max(pageWidthRef.current, 1)
        : -velocityX / Math.max(pageWidthRef.current, 1);
      snapBack(dragX, normalizedVelocity);
    }
  }, [animateTurnToEnd, hasNext, hasPrevious, nextDragX, previousDragX, snapBack]);

  useEffect(() => {
    const handleKeyboardTurn = (event: KeyboardEvent) => {
      if (!keyboardEnabled || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isEditableTarget(event.target)) return;
      if (event.key === 'ArrowRight' && hasNext) {
        event.preventDefault();
        turn('next');
      } else if (event.key === 'ArrowLeft' && hasPrevious) {
        event.preventDefault();
        turn('previous');
      }
    };

    window.addEventListener('keydown', handleKeyboardTurn);
    return () => window.removeEventListener('keydown', handleKeyboardTurn);
  }, [hasNext, hasPrevious, keyboardEnabled, turn]);

  const dragRail = (nextDirection: PageDirection) => {
    const isNext = nextDirection === 'next';
    const dragX = isNext ? nextDragX : previousDragX;
    const canTurn = isNext ? hasNext : hasPrevious;
    return (
      <motion.div
        aria-hidden="true"
        className={`open-book-turn__gesture open-book-turn__gesture--${nextDirection}`}
        data-drag-edge={nextDirection}
        drag={canTurn && !isTurning ? 'x' : false}
        dragConstraints={{
          left: isNext && canTurn ? -Math.max(pageWidth, 1) : 0,
          right: !isNext && canTurn ? Math.max(pageWidth, 1) : 0,
        }}
        dragDirectionLock
        dragElastic={0.035}
        dragMomentum={false}
        onDragEnd={(_event, info) => handleDragEnd(nextDirection, info.offset.x, info.velocity.x)}
        onDragStart={() => {
          if (isTurningRef.current || !canTurn) return;
          beginTurn(nextDirection, 'dragging');
          progress.set(0);
          (isNext ? nextDragX : previousDragX).set(0);
        }}
        onDrag={(_event, info) => {
          const dragProgress = isNext ? -info.offset.x : info.offset.x;
          progress.set(clampProgress(dragProgress / Math.max(pageWidthRef.current, 1)));
        }}
        style={{ x: dragX }}
        whileDrag={{ cursor: 'grabbing' }}
      />
    );
  };

  return (
    <div className={`open-book-turn open-book-turn--${singlePage ? 'single' : 'spread'}${turnState ? ` open-book-turn--${direction}` : ''}`}>
      <div className="open-book-turn__frame">
        <div className="open-book-turn__book" ref={frameRef}>
          <div aria-hidden="true" className="open-book-turn__spread" inert>
            <div className="open-book-turn__static-page open-book-turn__static-page--left" data-page-slot="left" data-page-empty={!leftPage ? 'true' : undefined}>
              {leftPage ?? <BlankPage />}
            </div>
            <div className="open-book-turn__static-page open-book-turn__static-page--right" data-page-slot="right">
              {rightPage}
            </div>
          </div>

          <div aria-hidden="true" className="open-book-turn__underlay open-book-turn__underlay--previous" inert>
            {previousPage ?? <BlankPage />}
          </div>
          <div aria-hidden="true" className="open-book-turn__underlay open-book-turn__underlay--next" inert>
            {nextPage ?? <BlankPage />}
          </div>
          <div aria-hidden="true" className="open-book-turn__spine" />

          {turnState && (
            <motion.div
              aria-hidden="true"
              className={`open-book-turn__leaf open-book-turn__leaf--${direction}`}
              data-turn-phase={turnState.phase}
              key={pageKey}
              style={{ rotateY, transformOrigin: direction === 'next' ? 'left center' : 'right center' }}
            >
              <div className="open-book-turn__face open-book-turn__face--front">
                <div className="open-book-turn__leaf-desktop">{turnFront}</div>
                <div className="open-book-turn__leaf-mobile">{turnFront}</div>
                <motion.div
                  aria-hidden="true"
                  className={`open-book-turn__curl-highlight open-book-turn__curl-highlight--${direction}`}
                  style={{ opacity: foldOpacity, scaleX: foldScale, transformOrigin: direction === 'next' ? 'left center' : 'right center' }}
                />
              </div>
              <div className="open-book-turn__face open-book-turn__face--back">
                <div className="open-book-turn__leaf-desktop">{turnBack}</div>
                <div className="open-book-turn__leaf-mobile">{turnBack}</div>
                <motion.div
                  aria-hidden="true"
                  className={`open-book-turn__curl-highlight open-book-turn__curl-highlight--${direction}`}
                  style={{ opacity: foldOpacity, scaleX: foldScale, transformOrigin: direction === 'next' ? 'left center' : 'right center' }}
                />
              </div>
            </motion.div>
          )}

          {turnState && (
            <>
              <motion.div
                aria-hidden="true"
                className={`open-book-turn__fold-shadow open-book-turn__fold-shadow--${direction}`}
                style={{ left: foldLeft, opacity: foldOpacity, scaleX: foldScale, transformOrigin: direction === 'next' ? 'left center' : 'right center' }}
              />
              <motion.div
                aria-hidden="true"
                className={`open-book-turn__paper-edge open-book-turn__paper-edge--${direction}`}
                style={{ left: foldLeft, opacity: foldOpacity }}
              />
            </>
          )}

          {dragRail('previous')}
          {dragRail('next')}
          <div className="open-book-turn__accessible-current">{leftPage}{rightPage}</div>
        </div>
      </div>

      <div aria-label="Sayfa çevirme" className="open-book-turn__controls" role="group">
        <button aria-label="Önceki sayfa" className="open-book-turn__control" disabled={!hasPrevious || isTurning} onClick={() => turn('previous')} type="button">
          <ArrowLeft aria-hidden="true" size={17} />
          <span>Önceki</span>
        </button>
        <button aria-label="Sonraki sayfa" className="open-book-turn__control" disabled={!hasNext || isTurning} onClick={() => turn('next')} type="button">
          <span>Sonraki</span>
          <ArrowRight aria-hidden="true" size={17} />
        </button>
      </div>
    </div>
  );
}

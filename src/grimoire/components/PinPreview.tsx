import { ChevronDown, Image as ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ElementGroup } from '../elementGroups';
import { portraitAssetPathForRecord } from '../../data/portraitAssets';
import { PortraitArtwork } from './PortraitArtwork';
import type { FolklorRecord } from '../../types/folklore';

interface PinPreviewProps {
  group: ElementGroup;
  onClose: () => void;
  onRecordChange: (record: FolklorRecord) => void;
}

interface Point {
  x: number;
  y: number;
}

interface EdgeMotif {
  transform: string;
}

interface EdgeLayout {
  index: number;
  motifs: EdgeMotif[];
}

const CARD_WIDTH = 440;
const CARD_HEIGHT = 720;
const CARD_POINTS: readonly Point[] = [
  { x: 220, y: 30 },
  { x: 404, y: 114 },
  { x: 404, y: 606 },
  { x: 220, y: 690 },
  { x: 36, y: 606 },
  { x: 36, y: 114 },
];

function vector(from: Point, to: Point): Point {
  return { x: to.x - from.x, y: to.y - from.y };
}

function length(point: Point): number {
  return Math.hypot(point.x, point.y);
}

function cross(a: Point, b: Point): number {
  return a.x * b.y - a.y * b.x;
}

function unit(point: Point): Point {
  const magnitude = length(point) || 1;
  return { x: point.x / magnitude, y: point.y / magnitude };
}

function outwardNormal(tangent: Point): Point {
  return { x: tangent.y, y: -tangent.x };
}

function lineIntersection(pointA: Point, directionA: Point, pointB: Point, directionB: Point): Point | null {
  const denominator = cross(directionA, directionB);
  if (Math.abs(denominator) < 0.0001) return null;
  const delta = vector(pointA, pointB);
  const distanceAlongA = cross(delta, directionB) / denominator;
  return {
    x: pointA.x + directionA.x * distanceAlongA,
    y: pointA.y + directionA.y * distanceAlongA,
  };
}

function insetPolygon(points: readonly Point[], distance: number): Point[] {
  return points.map((current, index) => {
    const previous = points[(index + points.length - 1) % points.length];
    const next = points[(index + 1) % points.length];
    if (!previous || !next) return current;

    const previousEdge = vector(previous, current);
    const nextEdge = vector(current, next);
    const previousTangent = unit(previousEdge);
    const nextTangent = unit(nextEdge);
    const previousOutward = outwardNormal(previousTangent);
    const nextOutward = outwardNormal(nextTangent);
    const previousOffset = {
      x: current.x - previousOutward.x * distance,
      y: current.y - previousOutward.y * distance,
    };
    const nextOffset = {
      x: current.x - nextOutward.x * distance,
      y: current.y - nextOutward.y * distance,
    };

    return lineIntersection(previousOffset, previousTangent, nextOffset, nextTangent) ?? current;
  });
}

function svgPoints(points: readonly Point[]): string {
  return points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

function percentage(value: number): string {
  return `${Number(value.toFixed(2))}%`;
}

function cssPolygon(points: readonly Point[]): string {
  const coordinates = points.map(({ x, y }) => `${percentage((x / CARD_WIDTH) * 100)} ${percentage((y / CARD_HEIGHT) * 100)}`);
  return `polygon(${coordinates.join(', ')})`;
}

const CARD_CLIP_PATH = cssPolygon(CARD_POINTS);
const OUTER_HAIRLINE_POINTS = svgPoints(insetPolygon(CARD_POINTS, 9));
const INNER_HAIRLINE_POINTS = svgPoints(insetPolygon(CARD_POINTS, 13));

function svgMatrix(tangent: Point, normal: Point, origin: Point): string {
  return `matrix(${tangent.x.toFixed(5)} ${tangent.y.toFixed(5)} ${normal.x.toFixed(5)} ${normal.y.toFixed(5)} ${origin.x.toFixed(2)} ${origin.y.toFixed(2)})`;
}

function buildEdgeLayouts(points: readonly Point[]): EdgeLayout[] {
  return points.flatMap((start, index) => {
    const end = points[(index + 1) % points.length];
    if (!end) return [];

    const edge = vector(start, end);
    const edgeLength = length(edge);
    const tangent = unit(edge);
    const normal = outwardNormal(tangent);
    const cornerReserve = 22;
    const motifSpacing = 28;
    const motifCount = Math.max(2, Math.floor((edgeLength - cornerReserve * 2) / motifSpacing) + 1);
    const distanceBetweenMotifs = (edgeLength - cornerReserve * 2) / (motifCount - 1);
    const motifs = Array.from({ length: motifCount }, (_, motifIndex) => {
      const distanceAlongEdge = cornerReserve + motifIndex * distanceBetweenMotifs;
      const origin = {
        x: start.x + tangent.x * distanceAlongEdge,
        y: start.y + tangent.y * distanceAlongEdge,
      };
      return { transform: svgMatrix(tangent, normal, origin) };
    });

    return [{ index, motifs }];
  });
}

function buildCornerTransforms(points: readonly Point[]): string[] {
  return points.flatMap((vertex, index) => {
    const previous = points[(index + points.length - 1) % points.length];
    const next = points[(index + 1) % points.length];
    if (!previous || !next) return [];

    const previousNormal = outwardNormal(unit(vector(previous, vertex)));
    const nextNormal = outwardNormal(unit(vector(vertex, next)));
    const normal = unit({ x: previousNormal.x + nextNormal.x, y: previousNormal.y + nextNormal.y });
    const tangent = { x: -normal.y, y: normal.x };
    return [svgMatrix(tangent, normal, vertex)];
  });
}

function PinPreviewFrame() {
  const edgeLayouts = buildEdgeLayouts(CARD_POINTS);
  const finialTransforms = buildCornerTransforms(CARD_POINTS);

  return (
    <svg
      aria-hidden="true"
      className="pin-preview__frame"
      pointerEvents="none"
      preserveAspectRatio="none"
      viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}
    >
      <polygon
        data-boundary-line="outer"
        fill="none"
        points={OUTER_HAIRLINE_POINTS}
        stroke="#8E7C5E"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <polygon
        data-boundary-line="inner"
        fill="none"
        points={INNER_HAIRLINE_POINTS}
        stroke="#8E7C5E"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <g data-frame-ornaments>
        {edgeLayouts.map(({ index, motifs }) => (
          <g data-frame-edge={index} key={`edge-${index}`}>
            {motifs.map(({ transform }, motifIndex) => (
              <g data-edge-motif key={`edge-${index}-motif-${motifIndex}`} transform={transform}>
                <path d="M0 3 6 10 0 17-6 10Z" fill="none" stroke="#7D6D52" strokeWidth="1.15" />
                <path d="M0 7 2.5 10 0 13-2.5 10Z" fill="#243235" stroke="#635641" strokeWidth=".8" />
                <path d="M-6 10c-5 1-9 4-8 8 1 3 5 3 6 0 .5-2-2-3-3-1m17-7c5 1 9 4 8 8-1 3-5 3-6 0-.5-2 2-3 3-1" fill="none" stroke="#7D6D52" strokeLinecap="round" strokeWidth="1" />
                <path d="M-4 18h-5v3h7v-3m6 0h5v3H2v-3" fill="none" stroke="#635641" strokeWidth=".9" />
              </g>
            ))}
          </g>
        ))}
        {finialTransforms.map((transform, index) => (
          <g data-frame-finial key={`finial-${index}`} transform={transform}>
            <path d="M0 3 6 10 0 17-6 10Z" fill="#243235" stroke="#7D6D52" strokeWidth="1.2" />
            <path d="M0 7 2.5 10 0 13-2.5 10Z" fill="none" stroke="#635641" strokeWidth=".9" />
            <path d="M-5 11c-4 1-6 4-4 7 1.5 2 4 1 4-1 0-1.5-1.5-2-2.5-.8m12-5.2c4 1 6 4 4 7-1.5 2-4 1-4-1 0-1.5 1.5-2 2.5-.8" fill="none" stroke="#7D6D52" strokeWidth=".9" />
          </g>
        ))}
      </g>
    </svg>
  );
}

function isInsideCard(point: Point): boolean {
  let inside = false;
  for (let index = 0, previousIndex = CARD_POINTS.length - 1; index < CARD_POINTS.length; previousIndex = index, index += 1) {
    const current = CARD_POINTS[index];
    const previous = CARD_POINTS[previousIndex];
    if (!current || !previous) continue;
    const crossesEdge = (current.y > point.y) !== (previous.y > point.y)
      && point.x < ((previous.x - current.x) * (point.y - current.y)) / (previous.y - current.y) + current.x;
    if (crossesEdge) inside = !inside;
  }
  return inside;
}

export function PinPreview({ group, onClose, onRecordChange }: PinPreviewProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [scrollState, setScrollState] = useState({ hasOverflow: false, atBottom: true });
  const record = group.stories[storyIndex]?.record;
  const [portraitLoaded, setPortraitLoaded] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [portraitAspectRatio, setPortraitAspectRatio] = useState<number>();

  const updateScrollState = useCallback(() => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea) return;
    const hasOverflow = scrollArea.scrollHeight > scrollArea.clientHeight + 1;
    const atBottom = !hasOverflow || scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 4;
    setScrollState((current) => (
      current.hasOverflow === hasOverflow && current.atBottom === atBottom
        ? current
        : { hasOverflow, atBottom }
    ));
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const trapFocusAndClose = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowLeft' && storyIndex > 0) {
        event.preventDefault();
        setStoryIndex(storyIndex - 1);
        return;
      }
      if (event.key === 'ArrowRight' && storyIndex < group.stories.length - 1) {
        event.preventDefault();
        setStoryIndex(storyIndex + 1);
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('[tabindex="0"], button:not([disabled])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const focusIsOutside = !dialogRef.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || focusIsOutside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || focusIsOutside)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', trapFocusAndClose);
    return () => window.removeEventListener('keydown', trapFocusAndClose);
  }, [group.stories.length, onClose, storyIndex]);

  useLayoutEffect(() => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea) return;
    scrollArea.scrollTop = 0;
    updateScrollState();

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateScrollState);
    resizeObserver?.observe(scrollArea);
    if (scrollContentRef.current) resizeObserver?.observe(scrollContentRef.current);
    if (summaryRef.current) resizeObserver?.observe(summaryRef.current);
    window.addEventListener('resize', updateScrollState);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [record?.id, updateScrollState]);

  useEffect(() => {
    setPortraitLoaded(false);
    setPortraitFailed(false);
    setPortraitAspectRatio(undefined);
  }, [record?.id]);

  useEffect(() => {
    if (record) onRecordChange(record);
  }, [onRecordChange, record]);

  if (!record) return null;

  const portraitUrl = portraitAssetPathForRecord(record.id);
  const portraitHasImage = Boolean(portraitUrl) && portraitLoaded && !portraitFailed;
  const canScrollDown = scrollState.hasOverflow && !scrollState.atBottom;

  const handleScrollChevron = () => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea || !canScrollDown) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scrollArea.scrollBy({ top: 140, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const handleCardMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      onClose();
      return;
    }
    const point = {
      x: ((event.clientX - bounds.left) / bounds.width) * CARD_WIDTH,
      y: ((event.clientY - bounds.top) / bounds.height) * CARD_HEIGHT,
    };
    if (!isInsideCard(point)) onClose();
  };

  return (
    <div className="pin-preview-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        aria-label={`${record.name} anlatı kartı`}
        aria-modal="true"
        className="pin-preview"
        onMouseDown={handleCardMouseDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div aria-hidden="true" className="pin-preview__surface" style={{ clipPath: CARD_CLIP_PATH }} />
        <PinPreviewFrame />
        <div className="pin-preview__content">
          <button
            aria-label="Anlatı kartını kapat"
            className="pin-preview__close"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} strokeWidth={1.4} />
          </button>
          <div
            aria-label="Kaydırılabilir kart içeriği"
            className="pin-preview__scroll-area"
            data-mask-state={scrollState.hasOverflow && !scrollState.atBottom ? 'fade' : 'none'}
            onScroll={updateScrollState}
            ref={scrollAreaRef}
            role="region"
            tabIndex={0}
          >
            <div className="pin-preview__scroll-content" ref={scrollContentRef}>
              <div aria-hidden="true" className="pin-preview__safe-inset pin-preview__safe-inset--top" />
              <header className="pin-preview__header">
                <h2>{record.name}</h2>
              </header>
              {record.id !== 'dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi' ? <div
                className={`pin-preview__portrait${portraitHasImage ? ' has-image' : ''}`}
                data-aspect-ratio="16:9"
                style={portraitAspectRatio ? { aspectRatio: String(portraitAspectRatio) } : undefined}
                role="img"
                aria-label={portraitHasImage ? `${record.name} portresi` : `${record.name} için portre görsel alanı`}
              >
                <div className="pin-preview__portrait-inner">
                  {portraitUrl && !portraitFailed ? (
                    <PortraitArtwork
                      className="pin-preview__portrait-image"
                      onError={() => setPortraitFailed(true)}
                      onLoad={(width, height) => {
                        setPortraitAspectRatio(width / height);
                        setPortraitLoaded(true);
                      }}
                      recordId={record.id}
                    />
                  ) : null}
                  {!portraitHasImage ? (
                    <span className="pin-preview__portrait-placeholder">
                      <ImageIcon aria-hidden="true" size={21} strokeWidth={1.2} />
                      <span>Görsel alanı</span>
                    </span>
                  ) : null}
                </div>
              </div> : null}
              <p className="pin-preview__location">{record.location}</p>
              <p className="pin-preview__summary" ref={summaryRef}>{record.summary}</p>
            </div>
          </div>
          <button
            aria-hidden={!canScrollDown}
            aria-label="Kart içeriğini aşağı kaydır"
            className={`pin-preview__scroll-indicator${canScrollDown ? '' : ' is-hidden'}`}
            disabled={!canScrollDown}
            onClick={handleScrollChevron}
            tabIndex={canScrollDown ? 0 : -1}
            type="button"
          >
            <ChevronDown aria-hidden="true" size={20} strokeWidth={1.4} />
          </button>
        </div>
      </section>
    </div>
  );
}

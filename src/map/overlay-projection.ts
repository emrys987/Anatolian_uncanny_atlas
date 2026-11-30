export interface OverlayRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OverlayPoint {
  x: number;
  y: number;
}

/** Convert NDC to CSS pixels in an overlay positioned against the page. */
export function projectNdcToOverlay(ndcX: number, ndcY: number, canvasRect: OverlayRect, overlayRect: OverlayRect): OverlayPoint {
  return {
    x: canvasRect.left - overlayRect.left + ((ndcX + 1) / 2) * canvasRect.width,
    y: canvasRect.top - overlayRect.top + ((1 - ndcY) / 2) * canvasRect.height,
  };
}

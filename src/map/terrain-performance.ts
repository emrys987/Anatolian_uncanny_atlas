export const TERRAIN_MAX_DPR = 1.5;
export const TERRAIN_SLOW_FRAME_MS = 20;
export const TERRAIN_SLOW_FRAME_WINDOW_MS = 1000;

export function getP95FrameTimeMs(histogram: Uint16Array, frameCount: number): number {
  if (frameCount <= 0) return 0;
  const threshold = Math.ceil(frameCount * 0.95);
  let accumulated = 0;
  for (let milliseconds = 0; milliseconds < histogram.length; milliseconds += 1) {
    accumulated += histogram[milliseconds] ?? 0;
    if (accumulated >= threshold) return milliseconds;
  }
  return Math.max(0, histogram.length - 1);
}

export function shouldLowerTerrainDpr(currentDpr: number, sustainedSlowMs: number): boolean {
  return currentDpr > 1 && sustainedSlowMs >= TERRAIN_SLOW_FRAME_WINDOW_MS;
}

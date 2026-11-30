import { describe, expect, it } from 'vitest';
import { projectNdcToOverlay } from '../src/map/overlay-projection';

const canvasRect = { left: 100, top: 50, width: 800, height: 600 };
const overlayRect = { left: 80, top: 30, width: 840, height: 640 };

describe('map overlay projection', () => {
  it('projects normalized device coordinates relative to the actual canvas and overlay rectangles', () => {
    expect(projectNdcToOverlay(-1, 1, canvasRect, overlayRect)).toEqual({ x: 20, y: 20 });
    expect(projectNdcToOverlay(0, 0, canvasRect, overlayRect)).toEqual({ x: 420, y: 320 });
    expect(projectNdcToOverlay(1, -1, canvasRect, overlayRect)).toEqual({ x: 820, y: 620 });
  });

  it('stays in CSS pixels when both DOM rectangles move with page scroll', () => {
    const scrolledCanvas = { ...canvasRect, top: -350 };
    const scrolledOverlay = { ...overlayRect, top: -370 };
    expect(projectNdcToOverlay(0, 0, scrolledCanvas, scrolledOverlay)).toEqual({ x: 420, y: 320 });
  });
});

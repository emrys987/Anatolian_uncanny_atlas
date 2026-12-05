import * as THREE from 'three';
import {
  REGION_DETAIL_MAX_VERTICES,
  REGION_DETAIL_SKIRT_COLOR,
  REGION_DETAIL_SKIRT_FLOOR,
  REGION_DETAIL_TARGET_VERTICES,
  REGION_DETAIL_TOP_COLOR,
} from './region-detail-config';

const MAX_GRID_DIMENSION = 640;
const MIN_GRID_DIMENSION = 16;

type LocalRing = ReadonlyArray<readonly [number, number]>;

export interface RegionDetailScene {
  width: number;
  height: number;
  centerX?: number;
  centerY?: number;
}

export interface RegionDetailGeometryOptions {
  scene: RegionDetailScene;
  skirtRings?: readonly LocalRing[];
  targetVertices?: number;
  maxVertices?: number;
  skirtFloor?: number;
  topColor?: THREE.ColorRepresentation;
  skirtColor?: THREE.ColorRepresentation;
}

export interface RegionDetailGeometryResult {
  geometry: THREE.BufferGeometry;
  columns: number;
  rows: number;
  vertexCount: number;
  triangleCount: number;
}

function clampInteger(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, Math.round(Number.isFinite(value) ? value : minimum)));
}

function chooseGrid(aspect: number, targetVertices: number, maxVertices: number): { columns: number; rows: number } {
  const safeAspect = Math.max(0.15, Math.min(6, Number.isFinite(aspect) ? aspect : 1));
  const safeTarget = Math.max(256, targetVertices);
  const safeMaximum = Math.max(256, maxVertices);
  let columns = clampInteger(Math.sqrt(safeTarget / safeAspect), MIN_GRID_DIMENSION, MAX_GRID_DIMENSION);
  let rows = clampInteger(columns * safeAspect, MIN_GRID_DIMENSION, MAX_GRID_DIMENSION);
  while ((columns + 1) * (rows + 1) > safeMaximum && columns > MIN_GRID_DIMENSION) {
    columns -= 2;
    rows = clampInteger(columns * safeAspect, MIN_GRID_DIMENSION, MAX_GRID_DIMENSION);
  }
  return { columns, rows };
}

function normalizeRings(rings: readonly LocalRing[]): Array<Array<[number, number]>> {
  return rings
    .map((ring) => {
      const copy = ring.map(([x, y]) => [x, y] as [number, number]);
      const first = copy[0];
      const last = copy[copy.length - 1];
      if (first && last && (first[0] !== last[0] || first[1] !== last[1])) copy.push([first[0], first[1]]);
      return copy;
    })
    .filter((ring) => ring.length >= 2);
}

export function buildRegionDetailGeometry(options: RegionDetailGeometryOptions): RegionDetailGeometryResult {
  const { scene } = options;
  if (!(scene.width > 0) || !(scene.height > 0)) throw new Error('Region detail scene dimensions must be positive.');
  const targetVertices = options.targetVertices ?? REGION_DETAIL_TARGET_VERTICES;
  const maxVertices = Math.max(256, options.maxVertices ?? REGION_DETAIL_MAX_VERTICES);
  const skirtFloor = options.skirtFloor ?? REGION_DETAIL_SKIRT_FLOOR;
  const topColor = new THREE.Color(options.topColor ?? REGION_DETAIL_TOP_COLOR);
  const skirtColor = new THREE.Color(options.skirtColor ?? REGION_DETAIL_SKIRT_COLOR);
  const skirtTopColor = topColor.clone().multiplyScalar(0.78);
  const rings = normalizeRings(options.skirtRings ?? []);
  const ringSegments = rings.reduce((total, ring) => total + Math.max(0, ring.length - 1), 0);
  const ringVertexCount = ringSegments * 4;
  if (ringVertexCount + 256 > maxVertices) {
    throw new Error(`Region skirt needs ${ringVertexCount} vertices, leaving no room inside the ${maxVertices} vertex budget.`);
  }
  const aspect = scene.height / scene.width;
  const { columns, rows } = chooseGrid(
    aspect,
    targetVertices - ringVertexCount,
    maxVertices - ringVertexCount,
  );
  const gridVertexCount = (columns + 1) * (rows + 1);
  const vertexCount = gridVertexCount + ringVertexCount;
  const gridIndexCount = columns * rows * 6;
  const skirtIndexCount = ringSegments * 6;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const colors = new Float32Array(vertexCount * 3);
  const skirtFlags = new Float32Array(vertexCount);
  const skirtNormals = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(gridIndexCount + skirtIndexCount);
  let vertex = 0;
  let index = 0;

  const writeVertex = (
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    color: THREE.Color,
    skirt: number,
    normalX: number,
    normalY: number,
    normalZ: number,
  ) => {
    positions[vertex * 3] = x;
    positions[vertex * 3 + 1] = y;
    positions[vertex * 3 + 2] = z;
    uvs[vertex * 2] = u;
    uvs[vertex * 2 + 1] = v;
    colors[vertex * 3] = color.r;
    colors[vertex * 3 + 1] = color.g;
    colors[vertex * 3 + 2] = color.b;
    skirtFlags[vertex] = skirt;
    skirtNormals[vertex * 3] = normalX;
    skirtNormals[vertex * 3 + 1] = normalY;
    skirtNormals[vertex * 3 + 2] = normalZ;
    vertex += 1;
  };

  for (let row = 0; row <= rows; row += 1) {
    const y = -scene.height / 2 + (row / rows) * scene.height;
    for (let column = 0; column <= columns; column += 1) {
      const x = -scene.width / 2 + (column / columns) * scene.width;
      writeVertex(
        x,
        y,
        0,
        x / scene.width + 0.5,
        y / scene.height + 0.5,
        topColor,
        0,
        0,
        0,
        1,
      );
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices[index++] = a;
      indices[index++] = b;
      indices[index++] = c;
      indices[index++] = b;
      indices[index++] = d;
      indices[index++] = c;
    }
  }

  for (const ring of rings) {
    for (let point = 0; point + 1 < ring.length; point += 1) {
      const start = ring[point];
      const end = ring[point + 1];
      if (!start || !end) continue;
      const deltaX = end[0] - start[0];
      const deltaY = end[1] - start[1];
      const length = Math.hypot(deltaX, deltaY);
      if (length < 1e-9) continue;
      const normalX = deltaY / length;
      const normalY = -deltaX / length;
      const startU = start[0] / scene.width + 0.5;
      const startV = start[1] / scene.height + 0.5;
      const endU = end[0] / scene.width + 0.5;
      const endV = end[1] / scene.height + 0.5;
      const base = vertex;
      writeVertex(start[0], start[1], 0, startU, startV, skirtTopColor, 1, normalX, normalY, 0);
      writeVertex(end[0], end[1], 0, endU, endV, skirtTopColor, 1, normalX, normalY, 0);
      writeVertex(start[0], start[1], skirtFloor, startU, startV, skirtColor, 1, normalX, normalY, 0);
      writeVertex(end[0], end[1], skirtFloor, endU, endV, skirtColor, 1, normalX, normalY, 0);
      indices[index++] = base;
      indices[index++] = base + 1;
      indices[index++] = base + 2;
      indices[index++] = base + 1;
      indices[index++] = base + 3;
      indices[index++] = base + 2;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSkirt', new THREE.BufferAttribute(skirtFlags, 1));
  geometry.setAttribute('aSkirtNormal', new THREE.BufferAttribute(skirtNormals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0, index), 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    columns,
    rows,
    vertexCount: vertex,
    triangleCount: index / 3,
  };
}

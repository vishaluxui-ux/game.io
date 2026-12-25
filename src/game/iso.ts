/*
 * Isometric math. The room uses tile units: x runs down-right on screen, y runs down-left, z is up.
 * "World pixels" are screen pixels before the camera zooms and pans.
 */
export const HALF_W = 32;
export const HALF_H = 16;
export const UNIT_Z = 36;

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export const project = (x: number, y: number, z = 0): Point => ({
  x: (x - y) * HALF_W,
  y: (x + y) * HALF_H - z * UNIT_Z,
});

/** The spot on the floor under a world pixel. */
export function unproject(point: Point): Point {
  const across = point.x / HALF_W;
  const down = point.y / HALF_H;
  return { x: (down + across) / 2, y: (down - across) / 2 };
}

/** Moving 1 along x and y together looks the same as moving this far down. */
const VIEW_SLOPE = (2 * HALF_H) / UNIT_Z;
const EPS = 1e-6;

const apart = (a0: number, a1: number, b0: number, b1: number) => a1 <= b0 + EPS || b1 <= a0 + EPS;

function overlapOnScreen(a: Bounds, b: Bounds): boolean {
  const k = VIEW_SLOPE;
  return !(
    apart(a.x0 - a.y1, a.x1 - a.y0, b.x0 - b.y1, b.x1 - b.y0) ||
    apart(k * a.x0 - a.z1, k * a.x1 - a.z0, k * b.x0 - b.z1, k * b.x1 - b.z0) ||
    apart(k * a.y0 - a.z1, k * a.y1 - a.z0, k * b.y0 - b.z1, k * b.y1 - b.z0)
  );
}

const isBehind = (a: Bounds, b: Bounds) => a.x1 <= b.x0 + EPS || a.y1 <= b.y0 + EPS || a.z1 <= b.z0 + EPS;

/**
 * Painter's order, back to front. Sorting by x + y alone goes wrong for long items such as a sofa
 * or island, so items that overlap on screen are compared as boxes and x + y only breaks ties.
 */
export function depthSort<T extends { bounds: Bounds }>(entries: readonly T[]): T[] {
  const depth = ({ bounds: b }: T) => b.x0 + b.x1 + b.y0 + b.y1 + b.z0;
  const sorted = [...entries].sort((a, b) => depth(a) - depth(b));
  const visited = new Set<T>();
  const result: T[] = [];
  const visit = (entry: T) => {
    if (visited.has(entry)) return;
    visited.add(entry);
    for (const other of sorted) {
      if (other === entry || visited.has(other) || !overlapOnScreen(entry.bounds, other.bounds)) continue;
      if (isBehind(other.bounds, entry.bounds) && !isBehind(entry.bounds, other.bounds)) visit(other);
    }
    result.push(entry);
  };
  sorted.forEach(visit);
  return result;
}

/** Whether a world pixel is inside the outline of a box. */
export function hitsBox(point: Point, b: Bounds): boolean {
  const at = project(0, 0);
  const across = (point.x - at.x) / HALF_W;
  // The same three axes as overlapOnScreen, for a single point on the floor.
  const floor = unproject(point);
  const kx = VIEW_SLOPE * floor.x;
  const ky = VIEW_SLOPE * floor.y;
  return (
    across >= b.x0 - b.y1 &&
    across <= b.x1 - b.y0 &&
    kx >= VIEW_SLOPE * b.x0 - b.z1 &&
    kx <= VIEW_SLOPE * b.x1 - b.z0 &&
    ky >= VIEW_SLOPE * b.y0 - b.z1 &&
    ky <= VIEW_SLOPE * b.y1 - b.z0
  );
}

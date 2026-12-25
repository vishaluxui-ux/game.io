import type { Tile } from './grid';
import { isWalkable, wallBetween } from './grid';
import type { RoomLayout } from './types';

const DIAGONAL = Math.SQRT2;

export interface Goal extends Tile {
  /** Extra cost, to prefer some goals over others that are about as close. */
  penalty?: number;
}

/**
 * Shortest walk from one tile to the best of several goals, or null when none can be reached.
 * The result starts with the first tile. Diagonal steps are only taken when both corners are clear.
 */
export function findPath(room: RoomLayout, from: Tile, goals: readonly Goal[]): Tile[] | null {
  const { size } = room;
  const index = (tile: Tile) => tile.y * size + tile.x;
  const free = Array.from({ length: size * size }, (_, i) => isWalkable(room, { x: i % size, y: Math.floor(i / size) }));
  const canStep = (a: Tile, b: Tile) =>
    b.x >= 0 && b.y >= 0 && b.x < size && b.y < size && free[index(b)] === true && !wallBetween(room, a, b);

  const cost = new Array<number>(size * size).fill(Infinity);
  const cameFrom = new Array<Tile | null>(size * size).fill(null);
  const open: Tile[] = [from];
  cost[index(from)] = 0;

  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (cost[index(open[i]!)]! < cost[index(open[best]!)]!) best = i;
    const [tile] = open.splice(best, 1) as [Tile];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const next = { x: tile.x + dx, y: tile.y + dy };
        if (dx !== 0 && dy !== 0) {
          const sideX = { x: next.x, y: tile.y };
          const sideY = { x: tile.x, y: next.y };
          const clear = canStep(tile, sideX) && canStep(sideX, next) && canStep(tile, sideY) && canStep(sideY, next);
          if (!clear) continue;
        } else if (!canStep(tile, next)) continue;
        const total = cost[index(tile)]! + (dx !== 0 && dy !== 0 ? DIAGONAL : 1);
        if (total >= cost[index(next)]! - 1e-9) continue;
        cost[index(next)] = total;
        cameFrom[index(next)] = tile;
        open.push(next);
      }
    }
  }

  let target: Goal | null = null;
  let lowest = Infinity;
  for (const goal of goals) {
    const total = (cost[index(goal)] ?? Infinity) + (goal.penalty ?? 0);
    if (total < lowest) {
      lowest = total;
      target = goal;
    }
  }
  if (!target) return null;

  const path: Tile[] = [];
  for (let tile: Tile | null = { x: target.x, y: target.y }; tile; tile = cameFrom[index(tile)] ?? null) path.unshift(tile);
  return path;
}

/** The closest free tile, for when furniture is put down where the character stands. */
export function nearestFreeTile(room: RoomLayout, from: Tile): Tile {
  let best = room.spawn;
  let lowest = Infinity;
  for (let y = 0; y < room.size; y++) {
    for (let x = 0; x < room.size; x++) {
      const distance = Math.hypot(x - from.x, y - from.y);
      if (distance < lowest && isWalkable(room, { x, y })) {
        lowest = distance;
        best = { x, y };
      }
    }
  }
  return best;
}

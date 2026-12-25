import { getFurniture } from '../data/furniture';
import type { CatalogItem, PlacedItem, RoomLayout, Rotation } from './types';

export interface Tile {
  x: number;
  y: number;
}

type Placement = Pick<PlacedItem, 'catalogId' | 'x' | 'y' | 'rotation'>;

export function footprint(item: CatalogItem, rotation: Rotation): [width: number, depth: number] {
  const [width, depth] = item.size;
  return rotation % 2 === 0 ? [width, depth] : [depth, width];
}

export function tilesOf(placement: Placement): Tile[] {
  const [width, depth] = footprint(getFurniture(placement.catalogId), placement.rotation);
  const tiles: Tile[] = [];
  for (let dy = 0; dy < depth; dy++) {
    for (let dx = 0; dx < width; dx++) tiles.push({ x: placement.x + dx, y: placement.y + dy });
  }
  return tiles;
}

export const inRoom = (room: RoomLayout, { x, y }: Tile) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < room.size && y < room.size;

const covers = (item: PlacedItem, tile: Tile) => tilesOf(item).some((t) => t.x === tile.x && t.y === tile.y);

/** Items on this tile, bottom to top: rug, then solid, then whatever stands on it. */
export function itemsAt(room: RoomLayout, tile: Tile): PlacedItem[] {
  const order = { rug: 0, solid: 1, top: 2 };
  return room.items
    .filter((item) => covers(item, tile))
    .sort((a, b) => order[getFurniture(a.catalogId).layer] - order[getFurniture(b.catalogId).layer]);
}

export const isWalkable = (room: RoomLayout, tile: Tile) =>
  inRoom(room, tile) && itemsAt(room, tile).every((item) => getFurniture(item.catalogId).layer === 'rug');

/** Whether a thin inside wall stands between two neighboring tiles. */
export function wallBetween(room: RoomLayout, a: Tile, b: Tile): boolean {
  return room.partitions.some(({ axis, at, from, to }) =>
    axis === 'x'
      ? a.x !== b.x && Math.max(a.x, b.x) === at && a.y >= from && a.y < to
      : a.y !== b.y && Math.max(a.y, b.y) === at && a.x >= from && a.x < to,
  );
}

/** Things standing on this item, such as the computer on the desk. */
export function itemsOnTop(room: RoomLayout, item: PlacedItem): PlacedItem[] {
  if (!getFurniture(item.catalogId).hasSurface) return [];
  return room.items.filter(
    (other) => getFurniture(other.catalogId).layer === 'top' && tilesOf(item).some((tile) => covers(other, tile)),
  );
}

/** Whether an item fits here. Pass ignoreUid when moving an item, so that it does not collide with itself. */
export function canPlace(room: RoomLayout, placement: Placement, ignoreUid?: string): boolean {
  const { layer } = getFurniture(placement.catalogId);
  const others: RoomLayout = { ...room, items: room.items.filter((item) => item.uid !== ignoreUid) };
  const tiles = tilesOf(placement);
  const split = tiles.some((a) =>
    tiles.some((b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 && wallBetween(room, a, b)),
  );
  if (split) return false;
  return tiles.every((tile) => {
    if (!inRoom(room, tile)) return false;
    const here = itemsAt(others, tile).map((item) => getFurniture(item.catalogId));
    if (here.some((other) => other.layer === layer)) return false;
    return layer !== 'top' || here.some((other) => other.hasSurface);
  });
}

/** Free tiles beside an item, where the character can stand to use it. */
export function standingTiles(room: RoomLayout, item: PlacedItem): Tile[] {
  const seen = new Set<string>();
  const result: Tile[] = [];
  // Something on a desk or counter is used from beside the whole piece of furniture under it.
  const base =
    getFurniture(item.catalogId).layer === 'top'
      ? (itemsAt(room, item).find((other) => getFurniture(other.catalogId).hasSurface) ?? item)
      : item;
  for (const { x, y } of tilesOf(base)) {
    for (const tile of [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]) {
      const key = `${tile.x},${tile.y}`;
      if (seen.has(key) || !isWalkable(room, tile) || wallBetween(room, tile, { x, y })) continue;
      seen.add(key);
      result.push(tile);
    }
  }
  return result;
}

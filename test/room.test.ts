import { expect, test } from 'vitest';
import { ACTIONS } from '../src/data/actions';
import { CHALLENGE_TEMPLATES } from '../src/data/challenges';
import { getFurniture } from '../src/data/furniture';
import { createStarterRoom } from '../src/data/starterRoom';
import { canPlace, isWalkable, itemsAt, standingTiles } from '../src/game/grid';

const room = createStarterRoom();

test('the starter room is 10x10 and every item has a valid place', () => {
  expect(room.floor).toHaveLength(10);
  expect(room.floor.every((row) => row.length === 10)).toBe(true);
  for (const item of room.items) expect(canPlace(room, item, item.uid), item.uid).toBe(true);
});

test('the character can walk from the spawn tile to everything usable', () => {
  const reached = new Set([`${room.spawn.x},${room.spawn.y}`]);
  const open = [room.spawn];
  expect(isWalkable(room, room.spawn)).toBe(true);
  for (let tile = open.pop(); tile; tile = open.pop()) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: tile.x + dx, y: tile.y + dy };
      const key = `${next.x},${next.y}`;
      if (!reached.has(key) && isWalkable(room, next)) {
        reached.add(key);
        open.push(next);
      }
    }
  }
  for (const item of room.items.filter((entry) => getFurniture(entry.catalogId).actions.length > 0)) {
    expect(standingTiles(room, item).some((tile) => reached.has(`${tile.x},${tile.y}`)), item.uid).toBe(true);
  }
});

test('the starter room can do every action, so every daily challenge is possible', () => {
  const available = new Set(room.items.flatMap((item) => getFurniture(item.catalogId).actions));
  for (const id of Object.keys(ACTIONS)) expect(available, id).toContain(id);
  for (const { goal } of CHALLENGE_TEMPLATES) if (goal !== 'earn') expect(available, goal).toContain(goal);
});

test('placement rules: no overlaps, no edges, and small items need a surface', () => {
  expect(canPlace(room, { catalogId: 'plant', x: 0, y: 0, rotation: 0 })).toBe(false);
  expect(canPlace(room, { catalogId: 'bed', x: 9, y: 6, rotation: 0 })).toBe(false);
  expect(canPlace(room, { catalogId: 'plant', x: 6, y: 5, rotation: 0 })).toBe(true);
  expect(canPlace(room, { catalogId: 'coffee-maker', x: 6, y: 5, rotation: 0 })).toBe(false);
  expect(canPlace(room, { catalogId: 'coffee-maker', x: 3, y: 0, rotation: 0 })).toBe(true);
  expect(itemsAt(room, { x: 5, y: 0 }).map((item) => item.catalogId)).toEqual(['desk', 'computer']);
});

import { expect, test } from 'vitest';
import { ACTIONS } from '../src/data/actions';
import { CHALLENGE_TEMPLATES } from '../src/data/challenges';
import { getFurniture } from '../src/data/furniture';
import { createStarterRoom } from '../src/data/starterRoom';
import { canPlace, isWalkable, itemsAt, standingTiles, wallBetween } from '../src/game/grid';
import { depthSort, hitsBox, project, unproject } from '../src/game/iso';
import { findPath } from '../src/game/pathfinding';

const room = createStarterRoom();

test('the starter room is 10x10 and every item has a valid place', () => {
  expect(room.floor).toHaveLength(10);
  expect(room.floor.every((row) => row.length === 10)).toBe(true);
  for (const item of room.items) expect(canPlace(room, item, item.uid), item.uid).toBe(true);
});

test('inside walls block walking and placing', () => {
  expect(wallBetween(room, { x: 5, y: 1 }, { x: 6, y: 1 })).toBe(true);
  expect(wallBetween(room, { x: 5, y: 2 }, { x: 6, y: 2 })).toBe(false);
  expect(canPlace(room, { catalogId: 'coffee-table', x: 8, y: 2, rotation: 1 })).toBe(false);
  // From the hall into the bathroom, the way goes around the end of the wall.
  const path = findPath(room, { x: 5, y: 1 }, [{ x: 8, y: 1 }]);
  expect(path).toContainEqual({ x: 5, y: 2 });
  expect(path).toContainEqual({ x: 6, y: 2 });
});

test('paths never cut across furniture, and blocked goals give no path', () => {
  const path = findPath(room, room.spawn, [{ x: 1, y: 1 }])!;
  expect(path[0]).toEqual(room.spawn);
  expect(path.every((tile) => isWalkable(room, tile))).toBe(true);
  expect(findPath(room, room.spawn, [{ x: 0, y: 0 }])).toBeNull();
});

test('the character can walk from the spawn tile to everything usable', () => {
  expect(isWalkable(room, room.spawn)).toBe(true);
  for (const item of room.items.filter((entry) => getFurniture(entry.catalogId).actions.length > 0)) {
    expect(findPath(room, room.spawn, standingTiles(room, item)), item.uid).not.toBeNull();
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
  expect(canPlace(room, { catalogId: 'plant', x: 6, y: 8, rotation: 0 })).toBe(true);
  expect(canPlace(room, { catalogId: 'coffee-maker', x: 6, y: 8, rotation: 0 })).toBe(false);
  expect(canPlace(room, { catalogId: 'coffee-maker', x: 1, y: 0, rotation: 0 })).toBe(true);
  expect(itemsAt(room, { x: 0, y: 6 }).map((item) => item.catalogId)).toEqual(['desk', 'computer']);
});

test('screen and room positions convert both ways', () => {
  const back = unproject(project(3.25, 7.5));
  expect(back.x).toBeCloseTo(3.25);
  expect(back.y).toBeCloseTo(7.5);
  const box = { x0: 2, y0: 2, z0: 0, x1: 3, y1: 3, z1: 2 };
  expect(hitsBox(project(2.5, 2.5, 1), box)).toBe(true);
  expect(hitsBox(project(4.5, 2.5, 0), box)).toBe(false);
});

test('a long item is drawn behind something in front of its far end', () => {
  // By x + y alone the sofa would be drawn over the person.
  const sofa = { name: 'sofa', bounds: { x0: 0, y0: 0, z0: 0, x1: 1, y1: 6, z1: 1 } };
  const person = { name: 'person', bounds: { x0: 1.2, y0: 0.2, z0: 0, x1: 1.8, y1: 0.8, z1: 2.4 } };
  expect(depthSort([person, sofa]).map((entry) => entry.name)).toEqual(['sofa', 'person']);
});

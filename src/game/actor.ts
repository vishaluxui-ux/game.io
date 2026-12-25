import { getFurniture } from '../data/furniture';
import { useGameStore } from '../store/gameStore';
import type { Tile } from './grid';
import { footprint, isWalkable, itemsAt, standingTiles, tilesOf } from './grid';
import type { Point } from './iso';
import { findPath, nearestFreeTile } from './pathfinding';
import type { Heading, Pose } from './render/person';
import type { ActionId, PlacedItem, RoomLayout, Rotation } from './types';

const TILES_PER_SECOND = 2.6;
/** Standing where the player can see the character's face is worth a short detour. */
const BACK_TURNED_PENALTY = 2.5;

/** Things held in the hands are used facing the player, after taking them from the furniture. */
const TURNS_AROUND: readonly ActionId[] = ['guitar', 'read', 'socialize'];
const TOWARD_PLAYER: Record<Heading, Heading> = { '+x': '+x', '-x': '+x', '+y': '+y', '-y': '+y' };

const FRONT: Record<Rotation, Heading> = { 0: '+y', 1: '+x', 2: '-y', 3: '-x' };

const POSES: Record<ActionId, Pose> = {
  cook: 'cook',
  eat: 'eat',
  snack: 'reach',
  coffee: 'reach',
  work: 'type',
  read: 'read',
  guitar: 'guitar',
  sleep: 'sleep',
  shower: 'shower',
  toilet: 'sit',
  wash: 'reach',
  relax: 'reach',
  socialize: 'phone',
};

/** Where on a piece of furniture the character sits, lies or stands, in its own space. */
const SEATS: Record<string, { x: number; y: number; z: number; pose: Pose }> = {
  sofa: { x: 1.5, y: 0.6, z: 0.72, pose: 'sit' },
  armchair: { x: 0.5, y: 0.6, z: 0.72, pose: 'sit' },
  'desk-chair': { x: 0.5, y: 0.5, z: 0.78, pose: 'sit-type' },
  toilet: { x: 0.5, y: 0.6, z: 0.66, pose: 'sit' },
  bed: { x: 0.56, y: 0.56, z: 0.96, pose: 'sleep' },
  shower: { x: 0.75, y: 1.2, z: 0.14, pose: 'shower' },
};

export interface Spot {
  position: Point;
  z: number;
  heading: Heading;
  pose: Pose;
  /** The furniture the character is on or in. It is drawn around them. */
  host: string | null;
}

/** Local furniture position to room position, matching how the drawing kit turns things. */
function onItem(item: PlacedItem, x: number, y: number): Point {
  const [w, d] = getFurniture(item.catalogId).size;
  const local = { 0: [x, y], 1: [y, w - x], 2: [w - x, d - y], 3: [d - y, x] }[item.rotation] as [number, number];
  return { x: item.x + local[0], y: item.y + local[1] };
}

const middle = (tile: Tile): Point => ({ x: tile.x + 0.5, y: tile.y + 0.5 });

const headingTo = (from: Point, to: Point): Heading => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? '+x' : '-x') : dy >= 0 ? '+y' : '-y';
};

const touching = (a: PlacedItem, b: PlacedItem) =>
  tilesOf(a).some((p) => tilesOf(b).some((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1));

const itemCenter = (item: PlacedItem): Point => {
  const [w, d] = footprint(getFurniture(item.catalogId), item.rotation);
  return { x: item.x + w / 2, y: item.y + d / 2 };
};

/** The furniture the character ends up on for this action, if any. */
function findHost(room: RoomLayout, action: ActionId, item: PlacedItem): PlacedItem | null {
  if (action === 'sleep' || action === 'shower' || action === 'toilet') return item;
  if (action === 'relax') {
    if (SEATS[item.catalogId]) return item;
    const from = itemCenter(item);
    const seats = room.items.filter((entry) => entry.catalogId === 'sofa' || entry.catalogId === 'armchair');
    const distance = (entry: PlacedItem) => Math.hypot(itemCenter(entry).x - from.x, itemCenter(entry).y - from.y);
    return seats.sort((a, b) => distance(a) - distance(b))[0] ?? null;
  }
  if (action === 'work') {
    const desk = itemsAt(room, item).find((entry) => getFurniture(entry.catalogId).hasSurface);
    return (desk && room.items.find((entry) => entry.catalogId === 'desk-chair' && touching(entry, desk))) ?? null;
  }
  return null;
}

/** Walks the character around and starts each queued task when they get there. Lives outside React. */
export class Actor {
  position: Point;
  z = 0;
  heading: Heading = '+x';
  pose: Pose = 'stand';
  host: string | null = null;
  /** Where the player asked the character to walk, for the marker on the floor. */
  destination: Tile | null = null;
  /** A short line of text to show the player, such as why something can't be done. */
  onMessage: (text: string) => void = () => {};

  private tile: Tile;
  private path: Tile[] = [];
  private taskId: number | null = null;
  private spot: Spot | null = null;
  private room: RoomLayout;

  constructor(room: RoomLayout) {
    this.room = room;
    this.tile = isWalkable(room, room.spawn) ? { ...room.spawn } : nearestFreeTile(room, room.spawn);
    this.position = middle(this.tile);
  }

  /** The player clicked an empty floor tile. */
  walkTo(tile: Tile) {
    const { queue, room } = useGameStore.getState();
    if (queue.length > 0) return this.onMessage('Finish or cancel the queue before walking off.');
    const path = findPath(room, this.tile, [tile]);
    if (!path) return this.onMessage('There is no way to get there.');
    this.standUp();
    this.path = path.slice(1);
    this.destination = tile;
  }

  update(seconds: number) {
    const { queue, room, speed, startNextTask, cancelTask } = useGameStore.getState();
    if (room !== this.room) this.roomChanged(room);

    const task = queue[0];
    if ((task?.id ?? null) !== this.taskId) {
      this.taskId = task?.id ?? null;
      this.standUp();
      this.path = [];
      this.destination = null;
      if (task) {
        const item = room.items.find((entry) => entry.uid === task.itemUid);
        const plan = item && this.plan(room, task.action, item);
        if (!plan) {
          this.onMessage('The way there is blocked, so that was skipped.');
          return cancelTask(task.id);
        }
        this.path = plan.path.slice(1);
        this.spot = plan.spot;
      }
    }

    this.walk(seconds * speed * TILES_PER_SECOND);
    if (this.path.length > 0) {
      this.pose = 'walk';
      return;
    }
    this.destination = null;
    if (!task || !this.spot) {
      this.pose = 'stand';
      return;
    }
    if (task.status === 'waiting') {
      startNextTask();
      if (useGameStore.getState().queue[0]?.id !== task.id) return;
    }
    Object.assign(this, { position: this.spot.position, z: this.spot.z, heading: this.spot.heading, pose: this.spot.pose, host: this.spot.host });
  }

  private plan(room: RoomLayout, action: ActionId, item: PlacedItem): { path: Tile[]; spot: Spot } | null {
    const host = findHost(room, action, item);
    const target = host ?? item;
    const center = itemCenter(target);
    const goals = standingTiles(room, target).map((tile) => {
      const heading = headingTo(middle(tile), center);
      return { ...tile, penalty: !host && !TURNS_AROUND.includes(action) && heading.startsWith('-') ? BACK_TURNED_PENALTY : 0 };
    });
    const path = findPath(room, this.tile, goals);
    const last = path?.at(-1);
    if (!path || !last) return null;

    const seat = host && SEATS[host.catalogId];
    if (host && seat) {
      const heading = seat.pose === 'shower' ? '+x' : FRONT[host.rotation];
      return { path, spot: { position: onItem(host, seat.x, seat.y), z: seat.z, heading, pose: seat.pose, host: host.uid } };
    }
    // Long furniture is faced straight on, from the tile the character stands on.
    const near = tilesOf(target).sort(
      (a, b) => Math.hypot(a.x - last.x, a.y - last.y) - Math.hypot(b.x - last.x, b.y - last.y),
    )[0]!;
    const base = getFurniture(target.catalogId).layer === 'top' ? itemsAt(room, target)[0] : undefined;
    const beside = tilesOf(base ?? target).find((t) => Math.abs(t.x - last.x) + Math.abs(t.y - last.y) === 1) ?? near;
    const facing = headingTo(middle(last), middle(beside));
    const heading = TURNS_AROUND.includes(action) ? TOWARD_PLAYER[facing] : facing;
    return {
      path,
      spot: { position: middle(last), z: 0, heading, pose: POSES[action], host: null },
    };
  }

  private walk(distance: number) {
    while (distance > 0 && this.path.length > 0) {
      const next = this.path[0]!;
      const goal = middle(next);
      const dx = goal.x - this.position.x;
      const dy = goal.y - this.position.y;
      const left = Math.hypot(dx, dy);
      if (left > 0.001) this.heading = headingTo(this.position, goal);
      if (left <= distance) {
        this.position = goal;
        this.tile = next;
        this.path.shift();
        distance -= left;
      } else {
        this.position = { x: this.position.x + (dx / left) * distance, y: this.position.y + (dy / left) * distance };
        distance = 0;
      }
    }
  }

  /** Back onto the floor tile beside whatever the character was using. */
  private standUp() {
    if (this.host) this.position = middle(this.tile);
    this.z = 0;
    this.host = null;
    this.spot = null;
    this.pose = 'stand';
  }

  private roomChanged(room: RoomLayout) {
    this.room = room;
    this.standUp();
    this.path = [];
    this.destination = null;
    // Plans the current task again, because its furniture or the way there may have moved.
    this.taskId = null;
    if (!isWalkable(room, this.tile)) this.tile = nearestFreeTile(room, this.tile);
    this.position = middle(this.tile);
  }
}

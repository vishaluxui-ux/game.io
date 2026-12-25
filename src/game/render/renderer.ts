import { ACTIONS } from '../../data/actions';
import { getFurniture } from '../../data/furniture';
import type { GameState } from '../../store/gameStore';
import type { Actor } from '../actor';
import type { Camera } from '../camera';
import type { Tile } from '../grid';
import { footprint, itemsAt } from '../grid';
import type { Bounds, Point } from '../iso';
import { HALF_W, UNIT_Z, depthSort, hitsBox, project, unproject } from '../iso';
import { moodBand, moodOf } from '../rules';
import type { PlacedItem, RoomLayout } from '../types';
import { ASPHALT, CITY_AREA, CITY_SCALE, drawCity } from './city';
import type { Ctx, Kit, Part } from './kit';
import { INK, polygon, shade } from './kit';
import { buildModel } from './models';
import { drawBackHair, drawHead, drawPerson } from './person';
import { SHELL_AREA, drawPartition, drawShell } from './shell';

const MOOD_COLORS = { good: '#22D3EE', warning: '#F59E0B', critical: '#EF4444' } as const;
const MAX_DETAIL = 4;
const PERSON_HEIGHT = 2.5;
const FONT = "ui-rounded, 'Segoe UI', system-ui, sans-serif";

interface Sprite {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Entry {
  bounds: Bounds;
  draw: (ctx: Ctx) => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return [canvas, canvas.getContext('2d')!];
}

function baseHeight(room: RoomLayout, item: PlacedItem): number {
  if (getFurniture(item.catalogId).layer !== 'top') return 0;
  const under = itemsAt(room, item).find((entry) => getFurniture(entry.catalogId).hasSurface);
  return under ? getFurniture(under.catalogId).height : 0;
}

function itemBounds(room: RoomLayout, item: PlacedItem): Bounds {
  const furniture = getFurniture(item.catalogId);
  const [w, d] = footprint(furniture, item.rotation);
  const z0 = baseHeight(room, item);
  // Slightly inside its tiles, which leaves space for the thin inside walls.
  const gap = 0.07;
  return { x0: item.x + gap, y0: item.y + gap, z0, x1: item.x + w - gap, y1: item.y + d - gap, z1: z0 + furniture.height };
}

export class Renderer {
  /** The usable furniture under the pointer. */
  hovered: PlacedItem | null = null;

  private readonly ctx: Ctx;
  private city: HTMLCanvasElement | null = null;
  private shell: { image: HTMLCanvasElement; detail: number } | null = null;
  private readonly sprites = new Map<string, Sprite>();
  private readonly models = new Map<string, Kit>();
  private ratio = 1;
  private time = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly actor: Actor,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  resize(width: number, height: number, ratio: number) {
    this.ratio = ratio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.camera.resize(width, height);
  }

  /** The front-most usable furniture at a world pixel, or null when something plain is in front of it. */
  itemAt(room: RoomLayout, point: Point): PlacedItem | null {
    const solid = room.items.filter((item) => getFurniture(item.catalogId).layer !== 'rug');
    const sorted = depthSort(solid.map((item) => ({ item, bounds: itemBounds(room, item) })));
    const hit = sorted.reverse().find(({ bounds }) => hitsBox(point, bounds))?.item;
    if (!hit) return null;
    if (getFurniture(hit.catalogId).actions.length > 0) return hit;
    // A plain desk or counter passes the click on to what stands on it, and a desk chair to its desk.
    const next = hit.catalogId === 'desk-chair' ? sorted.find(({ item, bounds }) => item.catalogId === 'computer' && near(bounds, hit)) : undefined;
    return next?.item ?? topOf(room, hit);
  }

  tileAt(room: RoomLayout, point: Point): Tile | null {
    const { x, y } = unproject(point);
    const tile = { x: Math.floor(x), y: Math.floor(y) };
    return tile.x >= 0 && tile.y >= 0 && tile.x < room.size && tile.y < room.size ? tile : null;
  }

  render(state: GameState, seconds: number) {
    this.time += seconds;
    const { ctx, camera, ratio, actor } = this;
    const { room } = state;
    const scale = camera.scale * ratio;
    const detail = Math.min(MAX_DETAIL, Math.max(1, Math.ceil(scale)));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = ASPHALT;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, camera.offset.x * ratio, camera.offset.y * ratio);
    ctx.imageSmoothingQuality = 'high';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.drawImage(this.getCity(), CITY_AREA.left, CITY_AREA.top, CITY_AREA.width, CITY_AREA.height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(24,34,52,0.22)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();

    const { left, top, right, bottom } = SHELL_AREA;
    ctx.drawImage(this.getShell(room, detail), left, top, right - left, bottom - top);
    for (const item of room.items) {
      if (getFurniture(item.catalogId).layer === 'rug') this.drawItem(ctx, room, item, detail);
    }
    this.drawMarkers(ctx, room);

    const host = actor.host ? room.items.find((item) => item.uid === actor.host) : undefined;
    const entries: Entry[] = [];
    for (const item of room.items) {
      if (getFurniture(item.catalogId).layer === 'rug') continue;
      // The guitar is in the character's hands while they play it.
      if (actor.pose === 'guitar' && state.queue[0]?.itemUid === item.uid) continue;
      const bounds = itemBounds(room, item);
      if (item === host) bounds.z1 = Math.max(bounds.z1, actor.z + PERSON_HEIGHT);
      entries.push({
        bounds,
        draw: (target) => (item === host ? this.drawOccupied(target, state, item) : this.drawItem(target, room, item, detail)),
      });
    }
    for (const { axis, at, from, to, height } of room.partitions) {
      for (let i = from; i < to; i++) {
        const bounds: Bounds =
          axis === 'x'
            ? { x0: at - 0.07, x1: at + 0.07, y0: i, y1: i + 1, z0: 0, z1: height }
            : { x0: i, x1: i + 1, y0: at - 0.07, y1: at + 0.07, z0: 0, z1: height };
        entries.push({ bounds, draw: (target) => drawPartition(target, bounds, height < 2) });
      }
    }
    if (!host) {
      const { x, y } = actor.position;
      const r = 0.22;
      entries.push({
        bounds: { x0: x - r, y0: y - r, z0: 0, x1: x + r, y1: y + r, z1: PERSON_HEIGHT },
        draw: (target) => {
          const at = project(x, y);
          target.fillStyle = 'rgba(30,20,12,0.28)';
          target.beginPath();
          target.ellipse(at.x, at.y, 17, 8.5, 0, 0, Math.PI * 2);
          target.fill();
          this.drawActor(target, state, at);
        },
      });
    }
    for (const entry of depthSort(entries)) entry.draw(ctx);
    this.drawOverlay(ctx, state);
  }

  private getCity(): HTMLCanvasElement {
    if (!this.city) {
      const [canvas, ctx] = makeCanvas(CITY_AREA.width * CITY_SCALE, CITY_AREA.height * CITY_SCALE);
      ctx.scale(CITY_SCALE, CITY_SCALE);
      ctx.translate(-CITY_AREA.left, -CITY_AREA.top);
      ctx.lineJoin = 'round';
      ctx.fillStyle = ASPHALT;
      ctx.fillRect(CITY_AREA.left, CITY_AREA.top, CITY_AREA.width, CITY_AREA.height);
      drawCity(ctx);
      this.city = canvas;
    }
    return this.city;
  }

  private getShell(room: RoomLayout, detail: number): HTMLCanvasElement {
    if (this.shell?.detail !== detail) {
      const { left, top, right, bottom } = SHELL_AREA;
      const [image, ctx] = makeCanvas((right - left) * detail, (bottom - top) * detail);
      ctx.scale(detail, detail);
      ctx.translate(-left, -top);
      drawShell(ctx, room);
      this.shell = { image, detail };
      this.sprites.clear();
    }
    return this.shell.image;
  }

  private getModel(item: PlacedItem): Kit {
    const key = `${item.catalogId}:${item.rotation}`;
    let model = this.models.get(key);
    if (!model) {
      model = buildModel(item.catalogId, item.rotation);
      this.models.set(key, model);
    }
    return model;
  }

  private drawItem(ctx: Ctx, room: RoomLayout, item: PlacedItem, detail: number) {
    const key = `${item.catalogId}:${item.rotation}`;
    let sprite = this.sprites.get(key);
    if (!sprite) {
      const furniture = getFurniture(item.catalogId);
      const [w, d] = footprint(furniture, item.rotation);
      const margin = 34;
      const left = -d * HALF_W - margin;
      const top = -furniture.height * UNIT_Z - margin;
      const width = (w + d) * HALF_W + margin * 2;
      const height = project(w, d).y - top + margin / 2;
      const [image, target] = makeCanvas(width * detail, height * detail);
      target.scale(detail, detail);
      target.translate(-left, -top);
      this.getModel(item).draw(target);
      sprite = { image, left, top, width, height };
      this.sprites.set(key, sprite);
    }
    const at = project(item.x, item.y, baseHeight(room, item));
    ctx.drawImage(sprite.image, at.x + sprite.left, at.y + sprite.top, sprite.width, sprite.height);
  }

  /** Furniture with the character on it: its parts are sorted together with the character. */
  private drawOccupied(ctx: Ctx, state: GameState, item: PlacedItem) {
    const { position, z, pose } = this.actor;
    const origin = project(item.x, item.y);
    const x = position.x - item.x;
    const y = position.y - item.y;
    const r = pose === 'sleep' ? 0.2 : 0.14;
    const person: Part = {
      bounds: { x0: x - r, y0: y - r, z0: z, x1: x + r, y1: y + r, z1: z + PERSON_HEIGHT },
      draw: (target) => this.drawActor(target, state, project(x, y, z)),
    };
    ctx.save();
    ctx.translate(origin.x, origin.y);
    this.getModel(item).draw(ctx, [person]);
    ctx.restore();
  }

  private drawActor(ctx: Ctx, state: GameState, at: Point) {
    const { pose, heading } = this.actor;
    ctx.save();
    ctx.translate(at.x, at.y);
    if (pose === 'sleep') this.drawSleeper(ctx, state);
    else drawPerson(ctx, state.character, { pose, heading, time: this.time * (pose === 'walk' ? state.speed : 1) });
    if (pose === 'shower' || (pose === 'sit' && state.queue[0]?.action === 'toilet')) this.drawPrivacy(ctx, pose === 'shower');
    ctx.restore();
  }

  private drawSleeper(ctx: Ctx, state: GameState) {
    // The way the bed points on screen: from the pillow to the feet.
    const [dx, dy] = ({ '+y': [-1, 0.5], '+x': [1, 0.5], '-y': [1, -0.5], '-x': [-1, -0.5] } as const)[this.actor.heading];
    const breath = Math.sin(this.time * 1.6) * 0.8;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 27 + breath;
    ctx.beginPath();
    ctx.moveTo(dx * 27, dy * 27 + 1);
    ctx.lineTo(dx * 62, dy * 62 + 2);
    ctx.stroke();
    ctx.strokeStyle = shade('#C9BBA6', 1.12);
    ctx.lineWidth = 25 + breath;
    ctx.stroke();
    ctx.scale(dx > 0 ? -1 : 1, 1);
    ctx.rotate(0.35);
    drawBackHair(ctx, state.character);
    drawHead(ctx, state.character, false, true);
    ctx.restore();
  }

  /** Steam in the shower and classic mosaic blocks on the toilet. */
  private drawPrivacy(ctx: Ctx, steam: boolean) {
    if (steam) {
      for (let i = 0; i < 10; i++) {
        const x = Math.sin(i * 2.4 + this.time * 0.6) * 15;
        const y = -6 - i * 4.4 + Math.sin(this.time + i) * 2;
        ctx.fillStyle = 'rgba(240,250,252,0.72)';
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const size = 6;
    for (let row = 0; row < 5; row++) {
      for (let column = -4; column < 4; column++) {
        ctx.fillStyle = shade('#C9A98C', 0.8 + ((row * 3 + column * 5 + 40 + Math.floor(this.time * 3)) % 7) * 0.05);
        ctx.fillRect(column * size, -16 + row * size, size, size);
      }
    }
  }

  private drawMarkers(ctx: Ctx, room: RoomLayout) {
    if (this.hovered) {
      const [w, d] = footprint(getFurniture(this.hovered.catalogId), this.hovered.rotation);
      const { x, y } = this.hovered;
      polygon(ctx, [project(x, y), project(x + w, y), project(x + w, y + d), project(x, y + d)], 'rgba(103,232,249,0.45)', '#67E8F9', 2.5);
    }
    const goal = this.actor.destination;
    if (goal && goal.x < room.size) {
      const at = project(goal.x + 0.5, goal.y + 0.5);
      const pulse = 1 + Math.sin(this.time * 6) * 0.12;
      ctx.strokeStyle = '#67E8F9';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, 17 * pulse, 8.5 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The diamond, the action bubble and small effects. Always on top, so they are never hidden. */
  private drawOverlay(ctx: Ctx, state: GameState) {
    const { position, z, pose, heading } = this.actor;
    const at = project(position.x, position.y, z);
    const lying = pose === 'sleep';
    const seated = pose === 'sit' || pose === 'sit-type';
    const head = at.y - (lying ? 6 : seated ? 45 : 77);
    const task = state.queue[0]?.status === 'active' ? state.queue[0] : undefined;

    if (pose === 'eat') {
      const [dx, dy] = ({ '+x': [0.62, 0], '-x': [-0.62, 0], '+y': [0, 0.62], '-y': [0, -0.62] } as const)[heading];
      this.drawPlate(ctx, project(position.x + dx, position.y + dy, 1.37));
    }
    if (task?.action === 'cook' || task?.action === 'coffee') this.drawSteam(ctx, at.x + (heading === '-y' ? 24 : -24), at.y - 62);

    this.drawDiamond(ctx, at.x, head - 34 + Math.sin(this.time * 2.4) * 2.5, MOOD_COLORS[moodBand(moodOf(state.needs, state.buffs))]);
    if (lying) {
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 3; i++) {
        const t = (this.time * 0.45 + i / 3) % 1;
        ctx.globalAlpha = 1 - t;
        ctx.font = `700 ${9 + t * 9}px ${FONT}`;
        ctx.fillText('z', at.x - 18 - t * 16, head - 4 - t * 28);
      }
      ctx.globalAlpha = 1;
    }
    if (task) this.drawBubble(ctx, at.x + 18, head - 32, ACTIONS[task.action].bubble, task.elapsed / task.duration);
  }

  private drawPlate(ctx: Ctx, at: Point) {
    ctx.fillStyle = '#FBF7EE';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(at.x, at.y, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E9A23B';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y - 2, 8.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C9483B';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y - 4, 4, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    this.drawSteam(ctx, at.x, at.y - 8);
  }

  private drawSteam(ctx: Ctx, x: number, y: number) {
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const t = (this.time * 0.6 + i / 3) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${(1 - t) * 0.8})`;
      const sx = x + (i - 1) * 5;
      const sy = y - t * 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 4, sy - 4, sx, sy - 8);
      ctx.quadraticCurveTo(sx - 4, sy - 12, sx, sy - 16);
      ctx.stroke();
    }
  }

  private drawDiamond(ctx: Ctx, x: number, y: number, color: string) {
    const turn = Math.cos(this.time * 1.8) * 3;
    const top = { x, y: y - 14 };
    const bottom = { x, y: y + 14 };
    const left = { x: x - 8, y };
    const right = { x: x + 8, y };
    const front = { x: x + turn, y: y + 2 };
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * this.camera.scale * this.ratio;
    polygon(ctx, [top, right, bottom, left], color);
    ctx.restore();
    polygon(ctx, [top, left, front], shade(color, 1.55));
    polygon(ctx, [top, right, front], shade(color, 1.2));
    polygon(ctx, [bottom, left, front], shade(color, 0.95));
    polygon(ctx, [bottom, right, front], shade(color, 0.72));
    polygon(ctx, [top, right, bottom, left], undefined, shade(color, 0.5), 0.9);
  }

  /** Text stays the same size on screen at any zoom, so it is always readable. */
  private drawBubble(ctx: Ctx, x: number, y: number, text: string, progress: number) {
    const size = 1 / Math.max(0.75, this.camera.scale);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.font = `600 13px ${FONT}`;
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(31,41,55,0.94)';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0, -14, width, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.roundRect(8, 9, Math.max(2, (width - 16) * progress), 2, 1);
    ctx.fill();
    ctx.fillStyle = '#F9FAFB';
    ctx.fillText(text, 11, -1.5);
    ctx.restore();
  }
}

const near = (bounds: Bounds, item: PlacedItem) =>
  item.x >= bounds.x0 - 2 && item.x <= bounds.x1 + 2 && item.y >= bounds.y0 - 2 && item.y <= bounds.y1 + 2;

function topOf(room: RoomLayout, item: PlacedItem): PlacedItem | null {
  const [w, d] = footprint(getFurniture(item.catalogId), item.rotation);
  return (
    room.items.find(
      (other) =>
        getFurniture(other.catalogId).layer === 'top' &&
        other.x >= item.x &&
        other.x < item.x + w &&
        other.y >= item.y &&
        other.y < item.y + d,
    ) ?? null
  );
}

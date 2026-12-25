import { HALF_W, project } from '../iso';
import type { FloorType, RoomLayout } from '../types';
import { createRng } from '../../utils/dailySeed';
import type { Ctx, Face } from './kit';
import { INK, Kit, drawBox, polygon, shade, wallFace } from './kit';
import { foliage } from './models';

/* The parts of the apartment that never move: slab, floor, outer walls, wall decor and balcony. */

export const WALL_HEIGHT = 4;
const THICK = 0.22;
const CREAM = '#EFE3CD';
const TRIM = '#F7F1E6';
const TEAL = '#1F7A74';

/** Area the shell covers, in world pixels, for sizing its cached picture. */
export const SHELL_AREA = { left: -11 * HALF_W, top: -170, right: 13 * HALF_W, bottom: 350 };

const FLOOR_BASE: Record<FloorType, string> = {
  wood: '#C98D52',
  'kitchen-tile': '#EFE6D6',
  'bath-tile': '#CFE6EC',
  deck: '#A98A68',
};

function tileFace(x: number, y: number, ctx: Ctx) {
  return wallFaceOnFloor(ctx, x, y, 1, 1);
}

function wallFaceOnFloor(ctx: Ctx, x: number, y: number, w: number, d: number): Face {
  let result: Face | undefined;
  drawBox(ctx, { x0: x, y0: y, z0: 0, x1: x + w, y1: y + d, z1: 0 }, '#000000', {
    alpha: 0,
    ink: null,
    top: (face) => (result = face),
  });
  return result!;
}

function drawFloor(ctx: Ctx, room: RoomLayout) {
  const rng = createRng(7);
  room.floor.forEach((row, y) =>
    row.forEach((type, x) => {
      const face = tileFace(x, y, ctx);
      const base = FLOOR_BASE[type];
      if (type === 'wood' || type === 'deck') {
        for (let i = 0; i < 3; i++) {
          const tone = shade(base, 0.94 + rng() * 0.14);
          face.rect(0, i / 3, 1, (i + 1) / 3, tone, tone, 0.5);
          face.line(0, i / 3, 1, i / 3, '#8E5D33', 0.6);
          if (rng() < 0.4) {
            const joint = 0.15 + rng() * 0.7;
            face.line(joint, i / 3, joint, (i + 1) / 3, '#8E5D33', 0.6);
          }
        }
      } else {
        const cells = type === 'bath-tile' ? 2 : 1;
        for (let i = 0; i < cells; i++) {
          for (let j = 0; j < cells; j++) {
            face.rect(i / cells, j / cells, (i + 1) / cells, (j + 1) / cells, shade(base, 0.97 + rng() * 0.05), shade(base, 0.8), 0.7);
          }
        }
      }
    }),
  );
}

/** Paints bricks over a face that is `length` tiles wide and `height` tall. */
function bricks(face: Face, length: number, height: number) {
  const rng = createRng(21);
  const rows = Math.round(height / 0.17);
  const width = 0.46 / length;
  face.rect(0, 0, 1, 1, '#8E4A38');
  for (let row = 0; row < rows; row++) {
    for (let u = row % 2 ? -width / 2 : 0; u < 1; u += width) {
      const from = Math.max(0, u + width * 0.03);
      const to = Math.min(1, u + width * 0.95);
      face.rect(from, (row + 0.06) / rows, to, (row + 0.9) / rows, shade('#B5634A', 0.88 + rng() * 0.2));
    }
  }
}

function tiles(face: Face, length: number, height: number) {
  face.rect(0, 0, 1, 1, '#DCEFF3');
  for (let i = 1; i < length * 2; i++) face.line(i / (length * 2), 0, i / (length * 2), 1, '#B4D3DB', 0.6);
  for (let i = 1; i < height * 2; i++) face.line(0, i / (height * 2), 1, i / (height * 2), '#B4D3DB', 0.6);
}

function drawBalcony(ctx: Ctx) {
  const railing = (face: Face, posts: number) => {
    for (let i = 0; i <= posts; i++) face.line(i / posts, 0, i / posts, 1, '#2F363D', i % 5 === 0 ? 2.4 : 1.2);
    face.line(0, 1, 1, 1, '#2F363D', 3);
    face.line(0, 0.08, 1, 0.08, '#2F363D', 1.6);
  };
  drawBox(ctx, { x0: 7, y0: -2.6, z0: -0.35, x1: 10.2, y1: -THICK, z1: 0 }, '#A9886A');
  const deck = wallFaceOnFloor(ctx, 7, -2.6, 3.2, 2.38);
  for (let i = 1; i < 9; i++) deck.line(0, i / 9, 1, i / 9, '#7C6048', 0.7);
  railing(wallFace(ctx, [7, -2.5], [10.1, -2.5], 1.2), 16);
  for (const [x, y, size] of [[9.5, -1.9, 1], [9.4, -0.9, 0.72]] as const) {
    const at = project(x, y, 0.4);
    drawBox(ctx, { x0: x - 0.2, y0: y - 0.2, z0: 0, x1: x + 0.2, y1: y + 0.2, z1: 0.42 }, '#C96F45');
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(size, size);
    foliage(ctx, 9, 46, 9);
    ctx.restore();
  }
  railing(wallFace(ctx, [10.1, -THICK], [10.1, -2.5], 1.2), 12);
}

function drawOuterWalls(ctx: Ctx, size: number) {
  const h = WALL_HEIGHT;
  const left = (y0: number, y1: number) => wallFace(ctx, [0, y1], [0, y0], h);
  const right = (x0: number, x1: number) => wallFace(ctx, [x0, 0], [x1, 0], h);

  bricks(left(4, size), size - 4, h);
  left(0, 4).rect(0, 0, 1, 1, CREAM);
  right(0, 6).rect(0, 0, 1, 1, shade(CREAM, 0.94));
  tiles(right(6, size), size - 6, h);

  left(0, 4).rect(0, 0, 1, 0.05, TRIM, '#B9AB92', 0.6);
  right(0, 6).rect(0, 0, 1, 0.05, TRIM, '#B9AB92', 0.6);
  left(4, size).rect(0, 0, 1, 0.045, '#7A3F30', INK, 0.6);

  // Soft shadow where the two walls meet.
  const corner = project(0, 0);
  const shadow = ctx.createLinearGradient(corner.x - 40, 0, corner.x + 40, 0);
  shadow.addColorStop(0, 'rgba(60,40,20,0)');
  shadow.addColorStop(0.5, 'rgba(60,40,20,0.22)');
  shadow.addColorStop(1, 'rgba(60,40,20,0)');
  left(0, 1.3).rect(0, 0, 1, 1, shadow as unknown as string);
  right(0, 1.3).rect(0, 0, 1, 1, shadow as unknown as string);

  // Cut wall tops and ends.
  const cap = '#F3EBDC';
  const p = project;
  polygon(ctx, [p(0, 0, h), p(0, size, h), p(-THICK, size, h), p(-THICK, -THICK, h), p(size, -THICK, h), p(size, 0, h)], cap, INK, 1.1);
  polygon(ctx, [p(-THICK, size, -0.35), p(0, size, -0.35), p(0, size, h), p(-THICK, size, h)], '#D9CDB8', INK, 1.1);
  polygon(ctx, [p(size, 0, -0.35), p(size, -THICK, -0.35), p(size, -THICK, h), p(size, 0, h)], '#C3B69F', INK, 1.1);
}

function drawWallDecor(ctx: Ctx) {
  const at = (side: 'left' | 'right', from: number, to: number, z0: number, z1: number) =>
    side === 'left' ? wallFace(ctx, [0, to], [0, from], z1, z0) : wallFace(ctx, [from, 0], [to, 0], z1, z0);

  // Splashback behind the counters.
  for (const face of [at('left', 0, 3, 1.3, 2.2), at('right', 0, 4, 1.3, 2.2)]) {
    face.rect(0, 0, 1, 1, '#F8F4EA');
    for (let i = 1; i < 12; i++) face.line(i / 12, 0, i / 12, 1, '#D5CBB6', 0.5);
    for (let i = 1; i < 4; i++) face.line(0, i / 4, 1, i / 4, '#D5CBB6', 0.5);
  }

  // Window over the bookshelf corner, with blinds.
  const blinds = at('left', 3.1, 3.95, 2.85, 3.7);
  blinds.rect(-0.06, -0.08, 1.06, 1.08, '#A8713F', INK, 1);
  blinds.rect(0.04, 0.03, 0.96, 0.97, '#FFF3D2', INK, 0.7);
  for (let i = 1; i < 8; i++) blinds.line(0.04, i / 8, 0.96, i / 8, '#CDB98D', 0.9);

  // Framed print and book shelf on the brick.
  const print = at('left', 5.25, 6.05, 2.35, 3.35);
  print.rect(0, 0, 1, 1, '#E8D6B0', INK, 1);
  print.rect(0.13, 0.11, 0.87, 0.89, '#7FB7B2', INK, 0.7);
  print.oval(0.58, 0.63, 0.15, 0.12, '#F6C56B');
  print.rect(0.13, 0.11, 0.87, 0.36, '#C96F45');

  const kit = new Kit([1, 1], 0);
  const door = (color: string, count: number) => (face: Face) => {
    for (let i = 0; i < count; i++) {
      face.rect((i + 0.08) / count, 0.07, (i + 0.92) / count, 0.93, shade(color, 1.05), shade(color, 0.55), 0.8);
    }
  };
  kit.box(0, 6.5, 2.55, 0.42, 8.4, 2.65, '#A8713F');
  const spines = ['#C0563B', '#E0B04C', '#3F7F8C', '#D9CBB0', '#5B6F9A', '#4C8A62'];
  spines.forEach((color, i) => kit.box(0.06, 7.5 + i * 0.13, 2.65, 0.32, 7.62 + i * 0.13, 3.05 + (i % 3) * 0.07, color));
  kit.cylinder(0.2, 6.85, 2.65, 2.95, 0.1, '#E9D9B8');

  // Kitchen wall cupboards and the hood.
  kit.box(0, 0.5, 2.4, 0.5, 2.9, 3.6, TEAL, { right: door(TEAL, 4) });
  kit.box(0, 0, 2.4, 1.85, 0.5, 3.6, TEAL, { front: door(TEAL, 3) });
  kit.box(2.15, 0, 2.3, 2.85, 0.6, 2.5, '#AEBAC2');
  kit.box(2.33, 0, 2.5, 2.67, 0.3, 4, '#8D99A3');
  kit.box(3.05, 0, 2.4, 3.9, 0.5, 3.6, TEAL, { front: door(TEAL, 2) });
  kit.draw(ctx);

  // Front door.
  const entry = at('right', 4.45, 5.55, 0, 2.9);
  entry.rect(-0.07, 0, 1.07, 1.04, '#8A5A34', INK, 1.1);
  entry.rect(0.04, 0, 0.96, 0.98, '#B77B45', INK, 1);
  entry.rect(0.16, 0.54, 0.84, 0.9, shade('#B77B45', 0.93), '#7A4B2A', 0.8);
  entry.rect(0.16, 0.1, 0.84, 0.46, shade('#B77B45', 0.93), '#7A4B2A', 0.8);
  entry.oval(0.87, 0.48, 0.035, 0.016, '#F6D77A', INK, 0.7);

  // Bathroom mirror.
  const mirror = at('right', 8.15, 8.85, 1.85, 3.05);
  mirror.rect(0, 0, 1, 1, '#59636E', INK, 1);
  mirror.rect(0.09, 0.06, 0.91, 0.94, '#A9D6E5');
  mirror.line(0.25, 0.3, 0.6, 0.8, '#E8F8FC', 2.2);
  mirror.line(0.45, 0.25, 0.75, 0.68, '#E8F8FC', 1.4);
}

export function drawShell(ctx: Ctx, room: RoomLayout) {
  const { size } = room;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawBalcony(ctx);
  drawBox(ctx, { x0: -THICK, y0: -THICK, z0: -0.35, x1: size + 0.12, y1: size + 0.12, z1: 0 }, '#5A514B', { topColor: '#6B615A' });
  drawFloor(ctx, room);
  drawOuterWalls(ctx, size);
  drawWallDecor(ctx);
}

/** One inside wall, painted to match the rooms on both sides. */
export function drawPartition(ctx: Ctx, bounds: Parameters<typeof drawBox>[1], low: boolean) {
  drawBox(ctx, bounds, low ? '#E8EEF0' : CREAM, { topColor: '#F3EBDC' });
}

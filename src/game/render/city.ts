import { HALF_H, HALF_W, project } from '../iso';
import { createRng, pick } from '../../utils/dailySeed';
import type { Ctx, Face } from './kit';
import { drawBox, polygon, shade } from './kit';

/*
 * The neighborhood behind the apartment. It is painted once at a low resolution and stretched,
 * which gives the soft blur without the canvas blur filter that Safari does not support.
 */

const RANGE = 44;
const BLOCK = 19;
const STREET = 3.4;
/** The apartment's block starts here, so the room sits in the middle of it. */
const START = -3.4;

export const CITY_AREA = { left: -RANGE * 1.35 * HALF_W, top: -RANGE * 1.5 * HALF_H, width: RANGE * 2.7 * HALF_W, height: RANGE * 3 * HALF_H };
export const CITY_SCALE = 0.32;
export const ASPHALT = '#8B9094';

const WALLS = ['#C96A4C', '#D9A15B', '#B5573F', '#E0C294', '#8FA7AE', '#C58B6B', '#7F9CA8'] as const;
const AWNINGS = ['#C0453A', '#2F8A80', '#E0A63C', '#3F6FA0'] as const;

const ground = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string) =>
  polygon(ctx, [project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)], color);

function tree(ctx: Ctx, x: number, y: number, size: number) {
  const base = project(x, y);
  ctx.fillStyle = 'rgba(30,40,45,0.25)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, 34 * size, 16 * size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6B4A30';
  ctx.fillRect(base.x - 4 * size, base.y - 40 * size, 8 * size, 40 * size);
  for (const [dx, dy, r, color] of [
    [-16, -56, 24, '#4C8A4A'],
    [16, -58, 24, '#4C8A4A'],
    [0, -78, 27, '#5DA257'],
    [-6, -84, 15, '#79B869'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(base.x + dx * size, base.y + dy * size, r * size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function building(ctx: Ctx, rng: () => number, x: number, y: number, w: number, d: number, floors: number) {
  const color = pick(rng, WALLS);
  const awning = pick(rng, AWNINGS);
  const height = floors * 2.3 + 0.6;
  const windows = (length: number) => (face: Face) => {
    const columns = Math.max(2, Math.round(length / 1.5));
    for (let row = 0; row < floors; row++) {
      for (let i = 0; i < columns; i++) {
        const u = (i + 0.25) / columns;
        const v = (row * 2.3 + 0.65) / height;
        const lit = rng() < 0.3;
        face.rect(u, v, u + 0.5 / columns, v + 1.2 / height, lit ? '#FBE3A4' : '#4F6A7C', shade(color, 0.6), 2);
      }
    }
    face.rect(0, 2 / height, 1, 2.5 / height, awning);
    for (let i = 0; i < columns * 2; i++) {
      face.rect(i / columns / 2, 2 / height, (i + 0.5) / columns / 2, 2.5 / height, '#F5EBDA');
    }
  };
  drawBox(ctx, { x0: x, y0: y, z0: 0, x1: x + w, y1: y + d, z1: height }, color, { front: windows(w), right: windows(d), ink: '#5A4238', topColor: '#B9AFA3' });
  drawBox(ctx, { x0: x + 0.5, y0: y + 0.5, z0: height, x1: x + w - 0.5, y1: y + d - 0.5, z1: height }, '#A39A90', { ink: null });
  drawBox(ctx, { x0: x + w * 0.3, y0: y + d * 0.3, z0: height, x1: x + w * 0.3 + 1.6, y1: y + d * 0.3 + 1.6, z1: height + 1 }, '#C9C2B8', { ink: '#5A4238' });
}

export function drawCity(ctx: Ctx) {
  const rng = createRng(114);
  const first = START - BLOCK * 3;
  const lots: { x: number; y: number }[] = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) lots.push({ x: first + i * BLOCK, y: first + j * BLOCK });

  for (const { x, y } of lots) {
    const end = BLOCK - STREET;
    ground(ctx, x, y, x + end, y + end, '#D3CCBF');
    ground(ctx, x + 1, y + 1, x + end - 1, y + end - 1, '#BDB8AC');
    // Lane dashes and a crossing at the corner of each block.
    for (let i = 0; i < end; i += 3) {
      ground(ctx, x + i, y + end + STREET / 2 - 0.1, x + i + 1.6, y + end + STREET / 2 + 0.1, '#D9D5C3');
      ground(ctx, x + end + STREET / 2 - 0.1, y + i, x + end + STREET / 2 + 0.1, y + i + 1.6, '#D9D5C3');
    }
    for (let i = 0; i < 5; i++) {
      ground(ctx, x + end - 2, y + end + 0.3 + i * 0.64, x + end - 0.2, y + end + 0.63 + i * 0.64, '#E8E6DE');
      ground(ctx, x + end + 0.3 + i * 0.64, y + end - 2, x + end + 0.63 + i * 0.64, y + end - 0.2, '#E8E6DE');
    }
  }

  lots.sort((a, b) => a.x + a.y - b.x - b.y);
  for (const { x, y } of lots) {
    if (x === START && y === START) {
      for (const [dx, dy] of [[1, 1], [6.5, 0.8], [0.8, 7]] as const) tree(ctx, x + dx, y + dy, 0.8);
      continue;
    }
    // Buildings between the player and the room stay low, so they never cover it.
    const near = x + y > START * 2;
    // Each building stands near the side of its block that faces the apartment, behind a row of trees.
    const from = (lot: number) => (lot < START ? 2.9 : 1.2);
    const streetTrees = (place: (along: number) => [number, number]) => {
      for (const along of [2.5, 8, 13.5]) tree(ctx, ...place(along), 0.7 + rng() * 0.3);
    };
    // Trees behind the buildings are painted first, so they never land on a roof.
    if (x >= START) streetTrees((along) => [x + 0.8, y + along]);
    if (y >= START) streetTrees((along) => [x + along, y + 0.8]);
    for (const dx of [0, 5.9]) {
      for (const dy of [0, 5.9]) {
        const floors = near ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 3);
        building(ctx, rng, x + from(x) + dx, y + from(y) + dy, 5.7, 5.7, floors);
      }
    }
    if (x < START) streetTrees((along) => [x + 14.8, y + along]);
    if (y < START) streetTrees((along) => [x + along, y + 14.8]);
  }
}

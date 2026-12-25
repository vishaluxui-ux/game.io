import { getFurniture } from '../../data/furniture';
import type { Rotation } from '../types';
import type { Ctx, Face } from './kit';
import { INK, Kit, shade } from './kit';

/* Every piece of furniture, drawn by code. Sizes are in tiles, with the front facing +y. */

const WOOD = '#B77B45';
const DARK_WOOD = '#7A4B2A';
const BUTCHER = '#E3B777';
const STEEL = '#AEBAC2';
const WHITE = '#F4F6F7';
const METAL = '#59636E';

type Model = (kit: Kit, color: string) => void;

const handle = (face: Face, u: number, v: number) => face.line(u, v - 0.06, u, v + 0.06, '#E9D7A8', 1.4);

/** Cupboard doors with a seam and handles. */
const doors = (count: number, color: string) => (face: Face) => {
  for (let i = 0; i < count; i++) {
    const u0 = i / count + 0.06 / count;
    const u1 = (i + 1) / count - 0.06 / count;
    face.rect(u0, 0.1, u1, 0.92, shade(color, 1.04), shade(color, 0.55), 0.8);
    handle(face, i % 2 === 0 ? u1 - 0.1 / count : u0 + 0.1 / count, 0.7);
  }
};

const drawers = (count: number, color: string) => (face: Face) => {
  for (let i = 0; i < count; i++) {
    const v0 = i / count + 0.05;
    face.rect(0.07, v0, 0.93, (i + 1) / count - 0.03, shade(color, 1.05), shade(color, 0.55), 0.8);
    face.line(0.4, v0 + 0.5 / count, 0.6, v0 + 0.5 / count, '#E9D7A8', 1.4);
  }
};

const BOOK_COLORS = ['#C0563B', '#E0B04C', '#3F7F8C', '#D9CBB0', '#5B6F9A', '#8A4F6D', '#4C8A62'];

function books(face: Face, v0: number, v1: number, seed: number) {
  let u = 0.12;
  for (let i = 0; u < 0.84; i++) {
    const n = (seed * 7 + i * 5) % 11;
    const width = 0.055 + (n % 3) * 0.018;
    if (n !== 4) {
      face.rect(u, v0, u + width, v0 + (v1 - v0) * (0.62 + (n % 4) * 0.09), BOOK_COLORS[(seed + i * 3) % BOOK_COLORS.length], INK, 0.5);
    }
    u += width + 0.006;
  }
}

/** One leaf that grows from the origin at an angle, with 0 pointing straight up. */
function leaf(ctx: Ctx, angle: number, length: number, width: number, color: string, notched = false) {
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -length * 0.45);
  ctx.strokeStyle = '#2F6B3C';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.translate(0, -length * 0.4);
  const l = length * 0.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-width, -l * 0.15, -width * 0.9, -l * 0.75, 0, -l);
  ctx.bezierCurveTo(width * 0.9, -l * 0.75, width, -l * 0.15, 0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#1D4427';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(0, -l * 0.85);
  if (notched) {
    for (const v of [0.35, 0.6]) {
      ctx.moveTo(-width * 0.75, -l * v);
      ctx.lineTo(-width * 0.25, -l * (v - 0.08));
      ctx.moveTo(width * 0.75, -l * v);
      ctx.lineTo(width * 0.25, -l * (v - 0.08));
    }
  }
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}

const GREENS = ['#3E8A4F', '#4FA05F', '#2F7440', '#5DAE68'] as const;

export function foliage(ctx: Ctx, count: number, length: number, width: number, notched = false) {
  for (let i = 0; i < count; i++) {
    // From the outside in, so the upright leaves end up in front.
    const spread = 1 - Math.floor(i / 2) / Math.ceil(count / 2);
    const angle = (i % 2 === 0 ? -1 : 1) * spread * 1.25;
    leaf(ctx, angle, length * (0.78 + 0.22 * (1 - spread) + (i % 3) * 0.05), width, GREENS[i % GREENS.length]!, notched);
  }
}

function drawGuitar(ctx: Ctx, flip: boolean) {
  ctx.scale(flip ? -1 : 1, 1);
  ctx.translate(0, -5);
  ctx.rotate(0.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.fillStyle = '#5A3620';
  ctx.beginPath();
  ctx.rect(-1.8, -56, 3.6, 36);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-3, -63, 6, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.bezierCurveTo(11, -28, 8, -18, 8, -16);
  ctx.bezierCurveTo(16, -10, 12, 2, 0, 2);
  ctx.bezierCurveTo(-12, 2, -16, -10, -8, -16);
  ctx.bezierCurveTo(-8, -18, -11, -28, 0, -27);
  ctx.fillStyle = '#D08A3E';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -15, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#3B2415';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, -5);
  ctx.lineTo(4, -5);
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -55);
  ctx.strokeStyle = '#F2E3C4';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

function screenPicture(face: Face) {
  face.rect(0.04, 0.07, 0.96, 0.93, '#8FD3F4', INK, 0.6);
  face.rect(0.04, 0.8, 0.96, 0.93, '#E8F5FB');
  face.rect(0.1, 0.18, 0.4, 0.7, '#5AA7E0');
  face.rect(0.46, 0.5, 0.88, 0.7, '#F6C56B');
  face.rect(0.46, 0.18, 0.88, 0.42, '#F08A6B');
}

function kitchenBase(kit: Kit, width: number, count: number, color: string, top?: (face: Face) => void) {
  kit.box(0.04, 0.02, 0, width - 0.04, 0.84, 0.12, '#2B3A3B');
  kit.box(0.01, 0.01, 0.12, width - 0.01, 0.9, 1.18, color, { front: doors(count, color), back: doors(count, color) });
  kit.box(0, 0, 1.18, width, 0.97, 1.3, BUTCHER, { top });
}

const seat = (kit: Kit, width: number, cushions: number, color: string) => {
  const feet = [0.1, width - 0.22];
  for (const x of feet) for (const y of [0.12, 0.76]) kit.box(x, y, 0, x + 0.12, y + 0.12, 0.18, DARK_WOOD);
  kit.box(0.06, 0.06, 0.18, width - 0.06, 0.94, 0.48, color);
  kit.box(0.06, 0.04, 0.48, width - 0.06, 0.3, 1.35, color, {
    back: (face) => {
      for (let i = 1; i < cushions; i++) face.line(i / cushions, 0.05, i / cushions, 0.95, shade(color, 0.55));
    },
  });
  const inner = width - 0.52;
  for (let i = 0; i < cushions; i++) {
    const x0 = 0.26 + (inner * i) / cushions;
    kit.box(x0, 0.3, 0.48, x0 + inner / cushions, 0.95, 0.72, shadeHex(color, 1.12));
  }
  kit.box(0.05, 0.3, 0.48, 0.26, 0.95, 0.95, color);
  kit.box(width - 0.26, 0.3, 0.48, width - 0.05, 0.95, 0.95, color);
};

/** shade() for places that need a #RRGGBB color back. */
function shadeHex(color: string, amount: number): string {
  const parts = shade(color, amount).match(/\d+/g) ?? [];
  return `#${parts.map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
}

const MODELS: Record<string, Model> = {
  desk: (kit, color) => {
    for (const x of [0.12, 2.76]) for (const y of [0.1, 0.8]) kit.box(x, y, 0, x + 0.1, y + 0.1, 1.05, METAL);
    kit.box(2.05, 0.12, 0.1, 2.7, 0.78, 1.0, '#D9DEE2', { front: drawers(3, '#D9DEE2') });
    kit.box(0.04, 0.02, 1.05, 2.96, 0.98, 1.15, color);
  },
  computer: (kit) => {
    for (const [x0, x1, y] of [
      [0.12, 0.9, 0.3],
      [0.96, 1.62, 0.3],
    ] as const) {
      kit.box((x0 + x1) / 2 - 0.12, y - 0.06, 0, (x0 + x1) / 2 + 0.12, y + 0.16, 0.05, '#2B3440');
      kit.box((x0 + x1) / 2 - 0.04, y, 0.05, (x0 + x1) / 2 + 0.04, y + 0.05, 0.3, '#2B3440');
      kit.box(x0, y, 0.3, x1, y + 0.08, 0.98, '#2B3440', { front: screenPicture });
    }
    kit.box(1.7, 0.24, 0, 1.92, 0.5, 0.62, '#343D49', {
      front: (face) => {
        face.oval(0.5, 0.3, 0.3, 0.2, '#11161C', '#7C8894');
        face.oval(0.5, 0.75, 0.18, 0.12, '#11161C', '#7C8894');
      },
    });
    kit.box(0.3, 0.6, 0, 1.15, 0.84, 0.05, '#39424E', {
      top: (face) => {
        for (const v of [0.3, 0.6]) face.line(0.05, v, 0.95, v, '#A9B4BF', 0.7);
      },
    });
    kit.box(1.3, 0.66, 0, 1.42, 0.82, 0.05, '#E5E9EC');
  },
  'desk-chair': (kit, color) => {
    kit.cylinder(0.5, 0.5, 0.02, 0.12, 0.3, '#262D36', 0.16);
    kit.cylinder(0.5, 0.5, 0.12, 0.6, 0.05, METAL);
    kit.box(0.2, 0.22, 0.6, 0.8, 0.82, 0.78, color);
    kit.box(0.22, 0.12, 0.85, 0.78, 0.22, 1.85, color, {
      back: (face) => face.rect(0.15, 0.12, 0.85, 0.88, undefined, shade(color, 1.35)),
      front: (face) => face.rect(0.15, 0.12, 0.85, 0.88, undefined, shade(color, 1.35)),
    });
  },
  bookshelf: (kit, color) => {
    kit.box(0.06, 0.04, 0, 0.94, 0.6, 2.9, color, {
      front: (face) => {
        for (let i = 0; i < 4; i++) {
          const v0 = 0.05 + i * 0.235;
          face.rect(0.09, v0, 0.91, v0 + 0.2, '#5D3B22', INK, 0.7);
          books(face, v0, v0 + 0.2, i + 2);
        }
      },
    });
    kit.cylinder(0.5, 0.32, 2.9, 3.1, 0.1, '#C96F45', 0.13);
    kit.picture(0.5, 0.32, 3.1, 3.7, 0.1, (ctx) => foliage(ctx, 7, 20, 5));
  },
  guitar: (kit) => {
    kit.box(0.34, 0.4, 0, 0.66, 0.6, 0.1, '#2F3640');
    kit.picture(0.5, 0.5, 0.1, 1.7, 0.2, drawGuitar);
  },
  sofa: (kit, color) => seat(kit, 3, 3, color),
  armchair: (kit, color) => seat(kit, 1, 1, color),
  'coffee-table': (kit, color) => {
    for (const x of [0.14, 1.76]) for (const y of [0.14, 0.76]) kit.box(x, y, 0, x + 0.1, y + 0.1, 0.55, DARK_WOOD);
    kit.box(0.06, 0.06, 0.55, 1.94, 0.94, 0.65, color, {
      top: (face) => {
        for (const v of [0.33, 0.66]) face.line(0.02, v, 0.98, v, shade(color, 0.75), 0.7);
      },
    });
  },
  tv: (kit, color) => {
    kit.box(0.06, 0.12, 0, 1.94, 0.82, 0.5, WOOD, { front: doors(2, WOOD) });
    kit.box(0.8, 0.4, 0.5, 1.2, 0.6, 0.56, color);
    kit.box(0.2, 0.44, 0.6, 1.8, 0.54, 1.75, color, {
      front: (face) => {
        face.rect(0.03, 0.05, 0.97, 0.95, '#31506B');
        face.rect(0.1, 0.12, 0.6, 0.5, '#5E8FB0');
        face.oval(0.72, 0.62, 0.12, 0.17, '#F2C879');
      },
      back: (face) => face.rect(0.25, 0.2, 0.75, 0.65, shade(color, 1.12), shade(color, 0.6)),
    });
  },
  rug: (kit, color) => {
    kit.box(0.12, 0.12, 0, 3.88, 2.88, 0.02, color, {
      ink: '#A7977A',
      top: (face) => {
        face.rect(0.05, 0.07, 0.95, 0.93, undefined, '#C2A878', 1.4);
        face.rect(0.09, 0.12, 0.91, 0.88, undefined, '#8FA59B', 1);
        for (let i = 0; i < 7; i++) {
          for (let j = 0; j < 4; j++) {
            face.oval(0.17 + i * 0.11, 0.24 + j * 0.175, 0.03, 0.045, (i + j) % 2 ? '#D3BB90' : '#C9A98C');
          }
        }
      },
    });
  },
  fridge: (kit, color) => {
    kit.box(0.04, 0.03, 0, 0.96, 0.92, 2.7, color, {
      front: (face) => {
        face.line(0, 0.36, 1, 0.36, INK, 1.1);
        face.line(0.13, 0.42, 0.13, 0.75, '#59636E', 2);
        face.line(0.13, 0.14, 0.13, 0.31, '#59636E', 2);
        face.rect(0.45, 0.62, 0.62, 0.69, '#F6D77A', INK, 0.5);
        face.rect(0.66, 0.7, 0.82, 0.78, '#F09A83', INK, 0.5);
      },
    });
  },
  stove: (kit, color) => {
    kit.box(0.02, 0.02, 0, 0.98, 0.93, 1.26, color, {
      front: (face) => {
        face.rect(0.12, 0.16, 0.88, 0.62, '#2B3036', INK);
        face.rect(0.2, 0.24, 0.8, 0.54, '#5B4A3A');
        face.line(0.14, 0.7, 0.86, 0.7, '#6A747E', 2);
        for (const u of [0.2, 0.4, 0.6, 0.8]) face.oval(u, 0.86, 0.05, 0.04, '#2B3036');
      },
    });
    kit.box(0.02, 0.02, 1.26, 0.98, 0.95, 1.32, '#3A4148', {
      top: (face) => {
        for (const u of [0.28, 0.72]) {
          for (const v of [0.28, 0.72]) face.oval(u, v, 0.17, 0.17, '#1F2429', '#77828D');
        }
      },
    });
    kit.cylinder(0.3, 0.32, 1.32, 1.52, 0.14, '#C9483B');
  },
  counter: (kit, color) => kitchenBase(kit, 1, 2, color),
  'kitchen-sink': (kit, color) => {
    kitchenBase(kit, 1, 2, color, (face) => {
      face.rect(0.15, 0.18, 0.85, 0.74, '#8D99A3', INK);
      face.rect(0.21, 0.25, 0.79, 0.68, '#C9D2D8');
    });
    kit.box(0.46, 0.08, 1.3, 0.54, 0.16, 1.72, STEEL);
    kit.box(0.46, 0.16, 1.64, 0.54, 0.4, 1.72, STEEL);
  },
  island: (kit, color) => {
    kit.box(0.12, 0.16, 0, 2.88, 0.84, 1.22, color, { front: doors(4, color), back: doors(4, color), left: doors(1, color), right: doors(1, color) });
    kit.box(0.02, 0.03, 1.22, 2.98, 0.97, 1.35, BUTCHER, {
      top: (face) => {
        for (const v of [0.25, 0.5, 0.75]) face.line(0.01, v, 0.99, v, '#C9975A', 0.6);
      },
    });
  },
  stool: (kit, color) => {
    for (const x of [0.28, 0.64]) for (const y of [0.28, 0.64]) kit.box(x, y, 0, x + 0.08, y + 0.08, 0.92, '#3A3F46');
    kit.cylinder(0.5, 0.5, 0.92, 1.05, 0.27, color);
  },
  'coffee-maker': (kit, color) => {
    kit.box(0.28, 0.2, 0, 0.72, 0.72, 0.08, '#2B3036');
    kit.box(0.28, 0.2, 0.08, 0.72, 0.42, 0.55, color);
    kit.cylinder(0.5, 0.57, 0.08, 0.3, 0.1, '#7B4A2D', 0.12);
    kit.box(0.28, 0.2, 0.55, 0.72, 0.7, 0.75, color, { front: (face) => face.oval(0.75, 0.5, 0.09, 0.2, '#F6D77A') });
  },
  bed: (kit, color) => {
    for (const x of [0.06, 1.8]) kit.box(x, 2.78, 0, x + 0.14, 2.94, 0.4, DARK_WOOD);
    kit.box(0.05, 0.04, 0, 1.95, 0.18, 1.5, color, {
      front: (face) => face.rect(0.06, 0.45, 0.94, 0.9, undefined, shade(color, 0.6)),
      back: (face) => face.rect(0.06, 0.1, 0.94, 0.9, undefined, shade(color, 0.6)),
    });
    kit.box(0.05, 0.18, 0.2, 1.95, 2.94, 0.45, color);
    kit.box(0.1, 0.2, 0.45, 1.9, 2.88, 0.78, WHITE);
    kit.box(0.2, 0.3, 0.78, 0.92, 0.82, 0.96, '#FFFFFF');
    kit.box(1.08, 0.3, 0.78, 1.8, 0.82, 0.96, '#FFFFFF');
    kit.box(0.06, 1.15, 0.5, 1.94, 2.91, 0.84, '#C9BBA6', {
      top: (face) => {
        face.rect(0, 0.9, 1, 1, '#F2ECE1', '#8E8271');
        face.line(0.2, 0.05, 0.32, 0.8, '#A99B86');
        face.line(0.62, 0.1, 0.55, 0.85, '#A99B86');
        face.line(0.85, 0.05, 0.8, 0.6, '#A99B86');
      },
    });
  },
  nightstand: (kit, color) => {
    kit.box(0.12, 0.08, 0.1, 0.88, 0.8, 0.77, color, { front: drawers(2, color) });
    for (const x of [0.14, 0.76]) kit.box(x, 0.66, 0, x + 0.1, 0.78, 0.1, DARK_WOOD);
    kit.box(0.08, 0.05, 0.77, 0.92, 0.85, 0.85, color);
  },
  wardrobe: (kit, color) => {
    kit.box(0.08, 0.06, 0, 1.92, 0.82, 0.12, DARK_WOOD);
    kit.box(0.05, 0.04, 0.12, 1.95, 0.88, 2.8, color, {
      front: (face) => {
        face.rect(0.04, 0.24, 0.49, 0.97, shade(color, 1.04), shade(color, 0.5));
        face.rect(0.51, 0.24, 0.96, 0.97, shade(color, 1.04), shade(color, 0.5));
        face.rect(0.04, 0.04, 0.96, 0.2, shade(color, 1.04), shade(color, 0.5));
        handle(face, 0.45, 0.58);
        handle(face, 0.55, 0.58);
        face.line(0.42, 0.12, 0.58, 0.12, '#E9D7A8', 1.6);
      },
    });
    kit.box(0.02, 0.02, 2.8, 1.98, 0.92, 2.9, color);
  },
  phone: (kit, color) => {
    kit.cylinder(0.32, 0.36, 0, 0.06, 0.1, DARK_WOOD);
    kit.cylinder(0.32, 0.36, 0.06, 0.45, 0.03, DARK_WOOD);
    kit.cylinder(0.32, 0.36, 0.45, 0.9, 0.2, color, 0.13);
    kit.box(0.56, 0.42, 0, 0.8, 0.72, 0.05, '#22323E', { top: (face) => face.rect(0.12, 0.1, 0.88, 0.9, '#67E8F9') });
  },
  shower: (kit, color) => {
    const glass = { alpha: 0.4, ink: '#4F7C8A' } as const;
    kit.box(0.08, 0.08, 0, 1.92, 1.92, 0.14, '#E5EDF0', {
      top: (face) => face.oval(0.5, 0.5, 0.05, 0.05, '#7C8A92'),
    });
    kit.box(0.94, 0.08, 1.3, 1.02, 0.14, 2.7, STEEL);
    kit.box(0.94, 0.14, 2.62, 1.02, 0.5, 2.7, STEEL);
    kit.cylinder(0.98, 0.55, 2.54, 2.62, 0.13, STEEL);
    kit.box(1.86, 0.14, 0.14, 1.9, 1.84, 3.1, color, glass);
    kit.box(0.1, 0.14, 0.14, 0.14, 1.84, 3.1, color, glass);
    kit.box(0.14, 1.86, 0.14, 1.86, 1.9, 3.1, color, {
      ...glass,
      front: (face) => {
        face.line(0.5, 0, 0.5, 1, '#4F7C8A', 1.2);
        face.line(0.56, 0.4, 0.56, 0.55, '#2F4B55', 2.4);
        face.line(0.12, 0.6, 0.3, 0.9, '#FFFFFF', 1.6);
      },
    });
    for (const [x, y] of [[1.86, 1.86], [0.08, 1.86], [1.86, 0.08]] as const) {
      kit.box(x, y, 0.14, x + 0.06, y + 0.06, 3.2, '#7D8B94');
    }
  },
  sink: (kit, color) => {
    kit.cylinder(0.5, 0.4, 0, 0.95, 0.12, color, 0.16);
    kit.box(0.14, 0.06, 0.95, 0.86, 0.76, 1.25, color, {
      top: (face) => face.oval(0.5, 0.42, 0.36, 0.3, '#C6DCE3', '#7E939B'),
    });
    kit.box(0.46, 0.1, 1.25, 0.54, 0.2, 1.5, STEEL);
    kit.box(0.46, 0.2, 1.44, 0.54, 0.38, 1.5, STEEL);
  },
  toilet: (kit, color) => {
    kit.cylinder(0.5, 0.56, 0, 0.5, 0.17, color, 0.22);
    kit.cylinder(0.5, 0.6, 0.5, 0.66, 0.27, color);
    kit.box(0.2, 0.04, 0.55, 0.8, 0.3, 1.35, color, { front: (face) => face.oval(0.5, 0.85, 0.08, 0.05, '#AEBAC2') });
    kit.box(0.17, 0.02, 1.35, 0.83, 0.33, 1.45, color);
  },
  plant: (kit) => {
    kit.cylinder(0.5, 0.5, 0, 0.55, 0.17, '#C96F45', 0.25);
    kit.picture(0.5, 0.5, 0.5, 2, 0.25, (ctx) => foliage(ctx, 11, 50, 12, true));
  },
  'floor-lamp': (kit, color) => {
    kit.cylinder(0.5, 0.5, 0, 0.07, 0.2, '#39424E');
    kit.cylinder(0.5, 0.5, 0.07, 1.9, 0.03, '#39424E');
    kit.cylinder(0.5, 0.5, 1.9, 2.5, 0.28, color, 0.17);
  },
};

export function buildModel(catalogId: string, rotation: Rotation): Kit {
  const { size, color } = getFurniture(catalogId);
  const model = MODELS[catalogId];
  if (!model) throw new Error(`No drawing for furniture: ${catalogId}`);
  const kit = new Kit(size, rotation);
  model(kit, color);
  return kit;
}

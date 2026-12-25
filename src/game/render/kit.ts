import type { Bounds, Point } from '../iso';
import { HALF_W, UNIT_Z, depthSort, project } from '../iso';
import type { Rotation } from '../types';

/* A small drawing kit: solid shapes with dark outlines, in the style of an illustrated cutaway. */

export type Ctx = CanvasRenderingContext2D;

export const INK = '#2A211D';

/** Lightens (above 1) or darkens (below 1) a #RRGGBB color. */
export function shade(color: string, amount: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  const channel = (shift: number) => {
    const c = (value >> shift) & 255;
    return Math.round(amount <= 1 ? c * amount : c + (255 - c) * (amount - 1));
  };
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

export function polygon(ctx: Ctx, points: readonly Point[], fill?: string, stroke?: string, width = 1) {
  ctx.beginPath();
  points.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** One flat side of a shape. u runs left to right and v bottom to top, both 0 to 1. */
export class Face {
  constructor(
    readonly ctx: Ctx,
    private readonly origin: Point,
    private readonly right: Point,
    private readonly up: Point,
  ) {}

  at(u: number, v: number): Point {
    return {
      x: this.origin.x + (this.right.x - this.origin.x) * u + (this.up.x - this.origin.x) * v,
      y: this.origin.y + (this.right.y - this.origin.y) * u + (this.up.y - this.origin.y) * v,
    };
  }

  rect(u0: number, v0: number, u1: number, v1: number, fill?: string, stroke?: string, width = 0.8) {
    polygon(this.ctx, [this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)], fill, stroke, width);
  }

  line(u0: number, v0: number, u1: number, v1: number, color = INK, width = 0.8) {
    const from = this.at(u0, v0);
    const to = this.at(u1, v1);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.beginPath();
    this.ctx.moveTo(from.x, from.y);
    this.ctx.lineTo(to.x, to.y);
    this.ctx.stroke();
  }

  oval(u: number, v: number, ru: number, rv: number, fill?: string, stroke?: string, width = 0.8) {
    const points = Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2;
      return this.at(u + Math.cos(angle) * ru, v + Math.sin(angle) * rv);
    });
    polygon(this.ctx, points, fill, stroke, width);
  }
}

type Side = 'front' | 'back' | 'left' | 'right';
type Paint = (face: Face) => void;

export interface BoxOptions extends Partial<Record<Side | 'top', Paint>> {
  /** Fill color of the top, when it differs. */
  topColor?: string;
  alpha?: number;
  ink?: string | null;
}

export interface Part {
  bounds: Bounds;
  draw: (ctx: Ctx) => void;
}

/** Which local side is seen on the two visible world sides, for each rotation. */
const SEEN: Record<Rotation, { plusY: Side; plusX: Side }> = {
  0: { plusY: 'front', plusX: 'right' },
  1: { plusY: 'left', plusX: 'front' },
  2: { plusY: 'back', plusX: 'left' },
  3: { plusY: 'right', plusX: 'back' },
};

export function drawBox(ctx: Ctx, b: Bounds, color: string, options: BoxOptions = {}, rotation: Rotation = 0) {
  const { x0, y0, z0, x1, y1, z1 } = b;
  const seen = SEEN[rotation];
  const ink = options.ink === undefined ? INK : (options.ink ?? undefined);
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;

  const left = [project(x0, y1, z0), project(x1, y1, z0), project(x1, y1, z1), project(x0, y1, z1)] as const;
  const right = [project(x1, y1, z0), project(x1, y0, z0), project(x1, y0, z1), project(x1, y1, z1)] as const;
  const top = [project(x0, y1, z1), project(x1, y1, z1), project(x1, y0, z1), project(x0, y0, z1)] as const;
  if (z1 - z0 > 0.001) {
    polygon(ctx, left, shade(color, 0.93), ink);
    options[seen.plusY]?.(new Face(ctx, left[0], left[1], left[3]));
    polygon(ctx, right, shade(color, 0.76), ink);
    options[seen.plusX]?.(new Face(ctx, right[0], right[1], right[3]));
  }
  polygon(ctx, top, options.topColor ?? shade(color, 1.12), ink);
  options.top?.(new Face(ctx, top[0], top[1], top[3]));
  ctx.restore();
}

function ring(ctx: Ctx, center: Point, rx: number, start = 0, end = Math.PI * 2) {
  ctx.ellipse(center.x, center.y, rx, rx / 2, 0, start, end);
}

export function drawCylinder(
  ctx: Ctx,
  [cx, cy, z0]: readonly [number, number, number],
  z1: number,
  radius: number,
  color: string,
  topRadius = radius,
) {
  const base = project(cx, cy, z0);
  const top = project(cx, cy, z1);
  const rBase = radius * HALF_W * Math.SQRT2;
  const rTop = topRadius * HALF_W * Math.SQRT2;
  const side = ctx.createLinearGradient(base.x - rBase, 0, base.x + rBase, 0);
  side.addColorStop(0, shade(color, 1));
  side.addColorStop(1, shade(color, 0.72));
  ctx.lineWidth = 1;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(top.x - rTop, top.y);
  ctx.lineTo(base.x - rBase, base.y);
  ctx.ellipse(base.x, base.y, rBase, rBase / 2, 0, Math.PI, 0, true);
  ctx.lineTo(top.x + rTop, top.y);
  ctx.closePath();
  ctx.fillStyle = side;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ring(ctx, top, rTop);
  ctx.fillStyle = shade(color, 1.15);
  ctx.fill();
  ctx.stroke();
}

/** Builds one piece of furniture in its own space: width along x, front facing +y. */
export class Kit {
  readonly parts: Part[] = [];

  constructor(
    private readonly size: readonly [number, number],
    readonly rotation: Rotation,
  ) {}

  /** Local floor position to position inside the rotated footprint. */
  spot(x: number, y: number): [number, number] {
    const [w, d] = this.size;
    switch (this.rotation) {
      case 0:
        return [x, y];
      case 1:
        return [y, w - x];
      case 2:
        return [w - x, d - y];
      case 3:
        return [d - y, x];
    }
  }

  bounds(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Bounds {
    const [ax, ay] = this.spot(x0, y0);
    const [bx, by] = this.spot(x1, y1);
    return { x0: Math.min(ax, bx), y0: Math.min(ay, by), z0, x1: Math.max(ax, bx), y1: Math.max(ay, by), z1 };
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, options?: BoxOptions) {
    const bounds = this.bounds(x0, y0, z0, x1, y1, z1);
    this.parts.push({ bounds, draw: (ctx) => drawBox(ctx, bounds, color, options, this.rotation) });
  }

  cylinder(x: number, y: number, z0: number, z1: number, radius: number, color: string, topRadius?: number) {
    const [cx, cy] = this.spot(x, y);
    const r = Math.max(radius, topRadius ?? 0);
    this.parts.push({
      bounds: { x0: cx - r, y0: cy - r, z0, x1: cx + r, y1: cy + r, z1 },
      draw: (ctx) => drawCylinder(ctx, [cx, cy, z0], z1, radius, color, topRadius),
    });
  }

  /** A flat picture that always faces the player. Its origin is the given spot, in world pixels. */
  picture(x: number, y: number, z0: number, z1: number, radius: number, paint: (ctx: Ctx, flip: boolean) => void) {
    const [cx, cy] = this.spot(x, y);
    this.parts.push({
      bounds: { x0: cx - radius, y0: cy - radius, z0, x1: cx + radius, y1: cy + radius, z1 },
      draw: (ctx) => {
        const at = project(cx, cy, z0);
        ctx.save();
        ctx.translate(at.x, at.y);
        paint(ctx, this.rotation % 2 === 1);
        ctx.restore();
      },
    });
  }

  draw(ctx: Ctx, extra: readonly Part[] = []) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const part of depthSort([...this.parts, ...extra])) part.draw(ctx);
  }
}

/** A vertical plane as a Face, for painting walls. Left and right are as the player sees them. */
export function wallFace(ctx: Ctx, from: readonly [number, number], to: readonly [number, number], height: number, z0 = 0) {
  const origin = project(from[0], from[1], z0);
  return new Face(ctx, origin, project(to[0], to[1], z0), { x: origin.x, y: origin.y - (height - z0) * UNIT_Z });
}

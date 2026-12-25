import type { Point } from './iso';
import { project } from './iso';

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 1.6;

/** The window size at which 100% zoom looks like the design mockup. */
const DESIGN = { width: 1344, height: 680, scale: 1.09 };
const SMALLEST_FIT = 0.55;
/** How far the view may move from the middle of the room, in world pixels. */
const PAN_LIMIT = { x: 300, y: 170 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export class Camera {
  zoom = 1;
  private targetZoom = 1;
  private pan: Point = { x: 0, y: 0 };
  /** The screen point that stays still while zooming. */
  private anchor: Point = { x: 0, y: 0 };
  private width = 1;
  private height = 1;
  private readonly home = project(5, 5, 1.5);
  onZoom: (zoom: number) => void = () => {};

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  get scale(): number {
    const fit = Math.max(SMALLEST_FIT, Math.min(this.width / DESIGN.width, this.height / DESIGN.height));
    return this.zoom * fit * DESIGN.scale;
  }

  /** World pixel shown at the middle of the screen. */
  private get center(): Point {
    return { x: this.home.x + this.pan.x, y: this.home.y + this.pan.y };
  }

  /** Where the world origin is on screen. */
  get offset(): Point {
    return { x: this.width / 2 - this.center.x * this.scale, y: this.height / 2 - this.center.y * this.scale };
  }

  toWorld(screen: Point): Point {
    const { x, y } = this.offset;
    return { x: (screen.x - x) / this.scale, y: (screen.y - y) / this.scale };
  }

  zoomBy(factor: number, anchor: Point = { x: this.width / 2, y: this.height / 2 }) {
    this.targetZoom = clamp(this.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.anchor = anchor;
    this.onZoom(this.targetZoom);
  }

  reset() {
    this.pan = { x: 0, y: 0 };
    this.zoomBy(1 / this.targetZoom);
  }

  panBy(dx: number, dy: number) {
    this.pan = {
      x: clamp(this.pan.x - dx / this.scale, -PAN_LIMIT.x, PAN_LIMIT.x),
      y: clamp(this.pan.y - dy / this.scale, -PAN_LIMIT.y, PAN_LIMIT.y),
    };
  }

  /** Eases toward the chosen zoom. */
  update(seconds: number) {
    if (this.zoom === this.targetZoom) return;
    const before = this.toWorld(this.anchor);
    const next = this.zoom + (this.targetZoom - this.zoom) * (1 - Math.exp(-seconds * 14));
    this.zoom = Math.abs(next - this.targetZoom) < 0.001 ? this.targetZoom : next;
    const after = this.toWorld(this.anchor);
    this.panBy((after.x - before.x) * this.scale, (after.y - before.y) * this.scale);
  }
}

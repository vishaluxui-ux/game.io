import * as THREE from 'three';
import { Batch, place, type Materials } from './batch';
import type { Nav, P } from './nav';

export const FLOOR = 0.18;
interface Opening { at: number; w: number; y0: number; y1: number; kind: 'window' | 'door' | 'open' }
export interface Plan {
  id: string; label: string; x: number; z: number; flip: boolean;
  w: number; d: number; h?: number;
  wing?: { x: number; w: number; p: number };
  /** Door position along the front, in local x. */
  door: number; doorWidth?: number;
  roof: 'gable' | 'flat';
  storeys?: number;
  walls: string; accent: string; base?: string; trim: string; roofA?: string; roofB?: string; floor: string; inner?: string;
  porch?: boolean; awning?: string; sign?: string; chimney?: number; bigWindows?: boolean;
}
export interface Spot extends P { face: number; pose?: 'sit' | 'stand' }
export interface Hit { act: string; label: string; box: THREE.Mesh; spot: Spot }

const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });

/** A building with a real interior. Its roof and near walls step aside when someone is inside. */
export class Building {
  group = new THREE.Group();
  roof!: THREE.Group;
  walls: { group: THREE.Group; normal: THREE.Vector3 }[] = [];
  inner: Batch;
  spots: Record<string, Spot> = {};
  hits: Hit[] = [];
  private matrix: THREE.Matrix4;
  private open = false;

  constructor(public plan: Plan, private mats: Materials, private nav: Nav) {
    this.matrix = place(plan.x, 0, plan.z, plan.flip ? Math.PI : 0);
    this.inner = new Batch(mats, this.matrix);
    this.shell();
  }
  /** Local building coordinates to the world. */
  world(x: number, z: number): P { const s = this.plan.flip ? -1 : 1; return { x: this.plan.x + s * x, z: this.plan.z + s * z }; }
  spot(name: string, x: number, z: number, face = 0, pose?: 'sit' | 'stand') { this.spots[name] = { ...this.world(x, z), face: face + (this.plan.flip ? Math.PI : 0), pose }; return this; }
  block(x: number, z: number, w: number, d: number) { const a = this.world(x - w / 2, z - d / 2), b = this.world(x + w / 2, z + d / 2); this.nav.fill(a.x, a.z, b.x, b.z, 1); }
  hit(act: string, label: string, x: number, y: number, z: number, w: number, h: number, d: number, spot: string) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMaterial);
    const p = this.world(x, z); box.position.set(p.x, y, p.z);
    this.hits.push({ act, label, box, spot: this.spots[spot] });
    return this;
  }
  contains(p: P) {
    const { w, d, wing } = this.plan, s = this.plan.flip ? -1 : 1, x = (p.x - this.plan.x) * s, z = (p.z - this.plan.z) * s;
    if (Math.abs(x) < w / 2 && Math.abs(z) < d / 2) return true;
    return !!wing && Math.abs(x - wing.x) < wing.w / 2 && z >= d / 2 && z < d / 2 + wing.p;
  }
  finish() { this.group.add(this.inner.build()); return this; }

  /** Lift the roof off, and drop the walls that stand between the camera and the room. */
  cutaway(open: boolean, view: THREE.Vector3) {
    this.open = open;
    this.roof.visible = !open;
    for (const w of this.walls) w.group.visible = !open || w.normal.dot(view) < 0.12;
  }
  get isOpen() { return this.open; }

  private shell() {
    const { w, d, wing, door, walls, accent, trim, floor, inner = 'plaster:#efe6d6', base = 'stone' } = this.plan;
    const H = this.plan.h ?? 2.75, b = this.inner, roof = new Batch(this.mats, this.matrix);
    const doorW = this.plan.doorWidth ?? 1.3;
    b.box(floor, 0, FLOOR - 0.1, 0, w, 0.2, d);
    b.box(base, 0, FLOOR - 0.14, 0, w + 0.3, 0.24, d + 0.3);
    if (wing) { b.box(floor, wing.x, FLOOR - 0.1, d / 2 + wing.p / 2, wing.w, 0.2, wing.p); b.box(base, wing.x, FLOOR - 0.14, d / 2 + wing.p / 2, wing.w + 0.3, 0.24, wing.p + 0.3); }

    const make = (x0: number, z0: number, x1: number, z1: number, openings: Opening[], skin: string, bodies: Batch) => {
      const len = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / len, tz = (z1 - z0) / len, ry = Math.atan2(-tz, tx), nx = -tz, nz = tx;
      const put = (key: string, into: Batch, a: number, y: number, ww: number, hh: number, dd: number, off = 0) =>
        into.box(key, x0 + tx * a + nx * off, FLOOR + y, z0 + tz * a + nz * off, ww, hh, dd, ry);
      const xs = [...new Set([0, len, ...openings.flatMap((o) => [o.at - o.w / 2, o.at + o.w / 2])])].sort((p, q) => p - q);
      const ys = [...new Set([0, 0.28, 0.95, H, ...openings.flatMap((o) => [o.y0, o.y1])])].filter((y) => y <= H).sort((p, q) => p - q);
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
        const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2, ww = xs[i + 1] - xs[i], hh = ys[j + 1] - ys[j];
        if (openings.some((o) => Math.abs(cx - o.at) < o.w / 2 && cy > o.y0 && cy < o.y1)) continue;
        const low = ys[j + 1] <= 0.28, into = low ? b : bodies;
        if (cy < 0.95) put(base, into, cx, cy, ww + 0.01, hh + 0.01, 0.2, 0.03); else put(skin, into, cx, cy, ww + 0.01, hh + 0.01, 0.14, 0);
        put(inner, into, cx, cy, ww + 0.01, hh + 0.01, 0.03, -0.085);
      }
      put(trim, bodies, len / 2, 0.97, len + 0.1, 0.07, 0.1, 0.12);
      put(trim, bodies, len / 2, H - 0.07, len + 0.12, 0.14, 0.06, 0.1);
      for (const a of [0, len]) put(trim, bodies, a, H / 2 + 0.5, 0.16, H - 1, 0.2, 0.02);
      for (const o of openings) {
        const hh = o.y1 - o.y0, y = (o.y0 + o.y1) / 2;
        if (o.kind === 'open') continue;
        for (const s of [-1, 1]) put(trim, bodies, o.at + s * (o.w / 2 + 0.03), y, 0.12, hh + 0.12, 0.24);
        put(trim, bodies, o.at, o.y1 + 0.05, o.w + 0.32, 0.14, 0.28, 0.02);
        if (o.kind === 'window') {
          put(trim, bodies, o.at, o.y0 - 0.04, o.w + 0.3, 0.1, 0.34, 0.05);
          put('glass', bodies, o.at, y, o.w, hh, 0.02);
          const n = Math.max(1, Math.round(o.w / 0.62));
          for (let k = 1; k < n; k++) put(trim, bodies, o.at - o.w / 2 + (o.w * k) / n, y, 0.07, hh, 0.09);
          put(trim, bodies, o.at, o.y0 + hh * 0.62, o.w, 0.05, 0.08);
          for (const s of [-1, 1]) put('fabric:#f3ead8', bodies, o.at + s * (o.w / 2 - 0.12), y + 0.05, 0.22, hh + 0.1, 0.04, -0.13);
        } else {
          // The door stands open against the wall.
          const hx = x0 + tx * (o.at - o.w / 2) + nx * -0.5, hz = z0 + tz * (o.at - o.w / 2) + nz * -0.5;
          bodies.box(accent, hx - tx * 0.02, FLOOR + 1.05, hz - tz * 0.02, 0.06, 2.08, 0.85, ry);
          bodies.ball('metal:#d9b25f', hx + tx * 0.06, FLOOR + 1, hz + tz * 0.06, 0.035);
        }
      }
      // Walking: solid except where there is a doorway.
      const steps = Math.ceil(len / 0.1);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * len;
        if (openings.some((o) => o.kind !== 'window' && Math.abs(a - o.at) < o.w / 2 - 0.05)) continue;
        this.block(x0 + tx * a, z0 + tz * a, 0.52, 0.52);
      }
    };
    const side = (nx: number, nz: number) => { const bodies = new Batch(this.mats, this.matrix); return { bodies, normal: new THREE.Vector3(nx, 0, nz).applyMatrix4(new THREE.Matrix4().extractRotation(this.matrix)) }; };
    const add = (s: ReturnType<typeof side>, extra?: THREE.Object3D) => { const g = s.bodies.build(); const holder = new THREE.Group(); holder.add(g); if (extra) holder.add(extra); this.walls.push({ group: holder, normal: s.normal }); this.group.add(holder); };

    const big = this.plan.bigWindows, win = (at: number, ww = 1.5): Opening => ({ at, w: ww, y0: big ? 0.55 : 1, y1: 2.25, kind: 'window' });
    const front = side(0, 1), back = side(0, -1), left = side(-1, 0), right = side(1, 0);
    const f: Opening[] = [{ at: w / 2 + door, w: doorW, y0: 0, y1: 2.15, kind: 'door' }];
    if (wing) f.push({ at: w / 2 + wing.x, w: wing.w - 0.24, y0: 0, y1: H - 0.25, kind: 'open' });
    const free = (x: number, ww: number) => Math.abs(x) + ww / 2 < w / 2 - 0.3 && Math.abs(x - door) > (doorW + ww) / 2 + 0.25 && (!wing || Math.abs(x - wing.x) > (wing.w + ww) / 2 + 0.1);
    const wide = big ? 2 : 1.3;
    for (let x = -w / 2 + 1.1; x < w / 2; x += 0.25) if (free(x, wide) && f.every((o) => o.kind !== 'window' || Math.abs(o.at - w / 2 - x) > wide + 0.45)) f.push(win(w / 2 + x, wide));
    make(-w / 2, d / 2, w / 2, d / 2, f, walls, front.bodies);
    make(w / 2, -d / 2, -w / 2, -d / 2, [win(w * 0.25), win(w * 0.75)], walls, back.bodies);
    make(-w / 2, -d / 2, -w / 2, d / 2, [win(d * 0.35)], walls, left.bodies);
    make(w / 2, d / 2, w / 2, -d / 2, [win(d * 0.6)], walls, right.bodies);
    if (wing) {
      const l = wing.x - wing.w / 2, r = wing.x + wing.w / 2, z = d / 2;
      make(l, z + wing.p, r, z + wing.p, [{ at: wing.w / 2, w: wing.w - 1.3, y0: 0.7, y1: 2.35, kind: 'window' }], accent, front.bodies);
      make(l, z, l, z + wing.p, [], walls, left.bodies);
      make(r, z + wing.p, r, z, [], walls, right.bodies);
    }

    this.makeRoof(roof, H + FLOOR);
    if (this.plan.porch) this.makePorch(roof, H + FLOOR);
    if (this.plan.awning) this.makeAwning(front.bodies);
    add(front, this.plan.sign ? this.makeSign(H) : undefined); add(back); add(left); add(right);
    this.roof = roof.build(); this.group.add(this.roof);
    this.spot('door', door, d / 2 + 1.2, 0); this.spot('entry', door, d / 2 - 1.1, Math.PI);
  }

  private makeRoof(r: Batch, y: number) {
    const { w, d, wing, walls, accent, trim, roofA = 'shingle', roofB = roofA } = this.plan, o = 0.5, t = 0.16;
    if (this.plan.roof === 'flat') {
      const extra = ((this.plan.storeys ?? 1) - 1) * 2.9;
      if (extra) {
        r.box(walls, 0, y + extra / 2, 0, w + 0.14, extra, d + 0.14);
        r.box(trim, 0, y + 0.08, 0, w + 0.4, 0.2, d + 0.4);
        for (const s of [-1, 1]) for (let x = -w / 2 + 1.4; x < w / 2 - 0.8; x += 2.1) {
          r.box(trim, x, y + extra * 0.52, s * (d / 2 + 0.08), 1.35, 1.75, 0.1); r.box('glass', x, y + extra * 0.52, s * (d / 2 + 0.14), 1.12, 1.52, 0.04);
          r.box(trim, x, y + extra * 0.52, s * (d / 2 + 0.17), 0.06, 1.52, 0.04); r.box(trim, x, y + extra * 0.52 - 0.88, s * (d / 2 + 0.16), 1.5, 0.1, 0.26);
        }
      }
      const top = y + extra;
      r.box('paving:#8d8a85', 0, top + 0.06, 0, w, 0.12, d);
      for (const s of [-1, 1]) { r.box(walls, 0, top + 0.3, s * d / 2, w + 0.3, 0.6, 0.24); r.box(walls, s * w / 2, top + 0.3, 0, 0.24, 0.6, d); r.box(trim, 0, top + 0.63, s * d / 2, w + 0.55, 0.12, 0.45); r.box(trim, s * w / 2, top + 0.63, 0, 0.45, 0.12, d + 0.4); }
      return;
    }
    const rise = d * 0.42, eave = -rise * o / (d / 2);
    for (const s of [-1, 1]) {
      const e = d / 2 + o, L = -w / 2 - o, R = w / 2 + o;
      r.slab(roofA, s > 0 ? [[L, y + eave, e], [R, y + eave, e], [R, y + rise, 0], [L, y + rise, 0]] : [[R, y + eave, -e], [L, y + eave, -e], [L, y + rise, 0], [R, y + rise, 0]], t);
      for (const x of [L, R]) r.slab(trim, [[x - 0.06, y + eave - 0.16, s * e], [x + 0.06, y + eave - 0.16, s * e], [x + 0.06, y + rise - 0.16, 0], [x - 0.06, y + rise - 0.16, 0]].slice() as [number, number, number][], 0.3);
      r.gable(walls, [s * w / 2, y, s * d / 2], [s * w / 2, y, -s * d / 2], [s * w / 2, y + rise, 0], new THREE.Vector3(s * 0.12, 0, 0));
      r.box(trim, 0, y + eave - 0.02, s * (e + 0.03), w + 2 * o + 0.1, 0.16, 0.07);
    }
    r.box(trim, 0, y + rise + 0.17, 0, w + 2 * o + 0.1, 0.12, 0.26);
    if (wing) {
      const wr = rise + 0.35, half = wing.w / 2, front = d / 2 + wing.p, out = -wr * o / half;
      for (const s of [-1, 1]) {
        const e = wing.x + s * (half + o), F = front + o;
        r.slab(roofB, s > 0 ? [[e, y + out, F], [e, y + out, 0], [wing.x, y + wr, 0], [wing.x, y + wr, F]] : [[e, y + out, 0], [e, y + out, F], [wing.x, y + wr, F], [wing.x, y + wr, 0]], t);
        r.slab(trim, [[e, y + out - 0.18, F + 0.03], [e, y + out - 0.18, F - 0.09], [wing.x, y + wr - 0.18, F - 0.09], [wing.x, y + wr - 0.18, F + 0.03]], 0.36);
      }
      r.gable(accent, [wing.x - half, y, front], [wing.x + half, y, front], [wing.x, y + wr, front], new THREE.Vector3(0, 0, 0.12));
      r.box(trim, wing.x, y + 0.02, front + 0.06, wing.w + 0.2, 0.2, 0.14);
      const wy = y + wr * 0.38;
      r.box(trim, wing.x, wy, front + 0.05, 1.5, 1.35, 0.14); r.box('glass', wing.x, wy, front + 0.11, 1.26, 1.1, 0.06); r.box(trim, wing.x, wy, front + 0.13, 0.12, 1.2, 0.08); r.box(trim, wing.x, wy + 0.12, front + 0.13, 1.3, 0.05, 0.07);
      r.box(trim, wing.x, wy - 0.74, front + 0.12, 1.75, 0.1, 0.3);
      r.box(trim, wing.x, y + wr + 0.17, front / 2 + 0.2, 0.26, 0.12, front + o + 0.1);
      r.box(trim, wing.x, y + wr - 0.45, front + o - 0.04, 0.1, 0.9, 0.1);
    }
    if (this.plan.chimney !== undefined) {
      const x = this.plan.chimney; r.box('stone', x, y + rise * 0.8, -0.9, 0.9, rise * 1.35, 0.8); r.box('stone:#c9b8a5', x, y + rise * 1.5, -0.9, 1.1, 0.16, 1); r.box('solid:#2b211d', x, y + rise * 1.6, -0.9, 0.5, 0.16, 0.4);
    }
  }
  private makePorch(r: Batch, y: number) {
    const { w, d, wing, door, trim, roofA = 'shingle' } = this.plan, z = d / 2;
    const left = wing && wing.x > door ? -w / 2 : wing ? wing.x + wing.w / 2 : -w / 2, right = wing && wing.x > door ? wing.x - wing.w / 2 : w / 2, out = 2, e = z + out + 0.3;
    r.slab(roofA, [[left - 0.4, y - 0.62, e], [right + 0.05, y - 0.62, e], [right + 0.05, y + 0.12, z - 0.1], [left - 0.4, y + 0.12, z - 0.1]], 0.14);
    r.box(trim, (left + right) / 2 - 0.15, y - 0.6, e, right - left + 0.5, 0.15, 0.08);
    const b = this.inner, mid = (left + right) / 2, ww = right - left;
    b.box('floor:#8a6448', mid, FLOOR - 0.08, z + out / 2, ww, 0.18, out); b.box('stone', mid, FLOOR - 0.14, z + out / 2, ww + 0.1, 0.2, out + 0.06);
    for (const x of [left + 0.15, door - 0.95, door + 0.95, right - 0.2]) {
      if (x < left || x > right) continue;
      b.box(trim, x, FLOOR + 1.1, z + out - 0.12, 0.17, 2.2, 0.17); b.box('stone', x, FLOOR + 0.3, z + out - 0.12, 0.34, 0.65, 0.34);
      this.block(x, z + out - 0.12, 0.4, 0.4);
    }
    for (const [a, c] of [[left + 0.15, door - 0.95], [door + 0.95, right - 0.2]]) {
      if (c - a < 0.5) continue;
      b.box(trim, (a + c) / 2, FLOOR + 0.88, z + out - 0.12, c - a, 0.08, 0.1); b.box(trim, (a + c) / 2, FLOOR + 0.2, z + out - 0.12, c - a, 0.06, 0.08);
      for (let x = a + 0.2; x < c; x += 0.17) b.box(trim, x, FLOOR + 0.54, z + out - 0.12, 0.04, 0.66, 0.04);
      this.block((a + c) / 2, z + out - 0.12, c - a, 0.45);
    }
  }
  private makeAwning(b: Batch) {
    const { w, d } = this.plan, n = Math.round(w / 0.55), s = (w - 0.4) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.2 + i * s, key = `fabric:${i % 2 ? '#f6efe2' : this.plan.awning}`;
      b.slab(key, [[x, FLOOR + 2.3, d / 2 + 1.5], [x + s, FLOOR + 2.3, d / 2 + 1.5], [x + s, FLOOR + 2.85, d / 2 + 0.1], [x, FLOOR + 2.85, d / 2 + 0.1]], 0.04);
      b.box(key, x + s / 2, FLOOR + 2.2, d / 2 + 1.5, s, 0.24, 0.03);
    }
  }
  private makeSign(H: number) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
    const g = c.getContext('2d')!; g.fillStyle = '#2c4a63'; g.fillRect(0, 0, 1024, 192); g.strokeStyle = '#f0dfb8'; g.lineWidth = 8; g.strokeRect(16, 16, 992, 160);
    g.fillStyle = '#fbf0d6'; g.font = '700 104px Outfit, "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.plan.sign!, 512, 102);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.82, 0.1), [0, 1, 2, 3, 4, 5].map((i) => i === 4 ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }) : new THREE.MeshStandardMaterial({ color: '#2c4a63' })));
    m.castShadow = true;
    const y = FLOOR + H + (this.plan.roof === 'flat' ? 0.45 : 0.1), z = this.plan.d / 2 + (this.plan.wing?.p ?? 0) + (this.plan.roof === 'flat' ? 0.3 : 0.75);
    m.applyMatrix4(this.matrix.clone().multiply(place(this.plan.wing?.x ?? 0, y, z)));
    return m;
  }
}

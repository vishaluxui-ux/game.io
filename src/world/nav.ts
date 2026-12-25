/** Walkable grid over the street with A* search and a little path smoothing. */
export interface P { x: number; z: number }
const CELL = 0.5;
export class Nav {
  readonly cols: number; readonly rows: number;
  private blocked: Uint8Array;
  constructor(private x0: number, private z0: number, x1: number, z1: number) {
    this.cols = Math.round((x1 - x0) / CELL); this.rows = Math.round((z1 - z0) / CELL);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }
  private col(x: number) { return Math.floor((x - this.x0) / CELL); }
  private row(z: number) { return Math.floor((z - this.z0) / CELL); }
  private at(c: number, r: number): P { return { x: this.x0 + (c + 0.5) * CELL, z: this.z0 + (r + 0.5) * CELL }; }
  private inside(c: number, r: number) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  isFree(x: number, z: number) { const c = this.col(x), r = this.row(z); return this.inside(c, r) && !this.blocked[r * this.cols + c]; }
  /** Mark every cell whose centre is in the rectangle. */
  fill(ax: number, az: number, bx: number, bz: number, value: 0 | 1) {
    const [x0, x1] = ax < bx ? [ax, bx] : [bx, ax], [z0, z1] = az < bz ? [az, bz] : [bz, az];
    for (let r = this.row(z0); r <= this.row(z1); r++) for (let c = this.col(x0); c <= this.col(x1); c++) {
      if (!this.inside(c, r)) continue;
      const p = this.at(c, r);
      if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1) this.blocked[r * this.cols + c] = value;
    }
  }
  /** The closest walkable point, for clicks on furniture or walls. */
  nearest(p: P): P {
    if (this.isFree(p.x, p.z)) return p;
    const c0 = this.col(p.x), r0 = this.row(p.z);
    for (let ring = 1; ring < 24; ring++) {
      let best: P | null = null, d = 1e9;
      for (let c = c0 - ring; c <= c0 + ring; c++) for (let r = r0 - ring; r <= r0 + ring; r++) {
        if (Math.max(Math.abs(c - c0), Math.abs(r - r0)) !== ring || !this.inside(c, r) || this.blocked[r * this.cols + c]) continue;
        const q = this.at(c, r), e = Math.hypot(q.x - p.x, q.z - p.z);
        if (e < d) { d = e; best = q; }
      }
      if (best) return best;
    }
    return p;
  }
  path(from: P, to: P): P[] {
    const goal = this.nearest(to), begin = this.nearest(from), n = this.cols;
    const s = this.row(begin.z) * n + this.col(begin.x), g = this.row(goal.z) * n + this.col(goal.x);
    if (s === g) return [goal];
    const cost = new Float32Array(this.blocked.length).fill(Infinity), came = new Int32Array(this.blocked.length).fill(-1);
    const gc = g % n, gr = Math.floor(g / n);
    const guess = (i: number) => { const dc = Math.abs((i % n) - gc), dr = Math.abs(Math.floor(i / n) - gr); return Math.max(dc, dr) + 0.414 * Math.min(dc, dr); };
    const heap: [number, number][] = [[guess(s), s]]; cost[s] = 0;
    const push = (v: [number, number]) => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1; if (l >= heap.length) break; const m = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l; if (heap[i][0] <= heap[m][0]) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [, i] = pop();
      if (i === g) break;
      const c = i % n, r = Math.floor(i / n);
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
        if (!dc && !dr) continue;
        const cc = c + dc, rr = r + dr;
        if (!this.inside(cc, rr) || this.blocked[rr * n + cc]) continue;
        if (dc && dr && (this.blocked[r * n + cc] || this.blocked[rr * n + c])) continue;
        const j = rr * n + cc, v = cost[i] + (dc && dr ? 1.414 : 1);
        if (v < cost[j]) { cost[j] = v; came[j] = i; push([v + guess(j), j]); }
      }
    }
    if (came[g] < 0) return [];
    const raw: P[] = [];
    for (let i = g; i !== s; i = came[i]) raw.push(this.at(i % n, Math.floor(i / n)));
    raw.reverse(); raw[raw.length - 1] = goal;
    const out: P[] = []; let here: P = begin, k = 0;
    while (k < raw.length) { let far = k; for (let j = Math.min(raw.length - 1, k + 40); j > k; j--) if (this.clear(here, raw[j])) { far = j; break; } out.push(raw[far]); here = raw[far]; k = far + 1; }
    return out;
  }
  private clear(a: P, b: P) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(d / 0.12), nx = -(b.z - a.z) / d * 0.2, nz = (b.x - a.x) / d * 0.2;
    for (let i = 0; i <= steps; i++) { const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps; if (!this.isFree(x + nx, z + nz) || !this.isFree(x - nx, z - nz)) return false; }
    return true;
  }
}

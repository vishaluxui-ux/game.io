import * as THREE from 'three';

/** Smooth shapes from blended primitives, turned into one continuous mesh. */
type V = readonly [number, number, number];
export interface Prim { d: (x: number, y: number, z: number) => number; k: number; bone: number }
export const pill = (a: V, b: V, ra: number, rb: number, k = 0.03, bone = 0, flat = 1): Prim => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = (b[2] - a[2]) / flat, l = bx * bx + by * by + bz * bz || 1;
  return { k, bone, d: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = (z - a[2]) / flat; let t = (px * bx + py * by + pz * bz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; const e = Math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - ra - (rb - ra) * t; return flat < 1 ? e * (0.5 + flat / 2) : e; } };
};
export const blob = (c: V, r: V, k = 0.03, bone = 0): Prim => ({
  k, bone, d: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], e = (z - c[2]) / r[2], m = Math.sqrt(a * a + b * b + e * e), n = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (e / r[2]) ** 2); return n < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (m * (m - 1)) / n; },
});
export type Field = (x: number, y: number, z: number) => number;
export const blend = (prims: Prim[], grow = 0): Field => (x, y, z) => {
  let d = 1e3; for (const p of prims) { const e = p.d(x, y, z), h = Math.max(p.k - Math.abs(d - e), 0) / p.k; d = Math.min(d, e) - h * h * p.k * 0.25; } return d - grow;
};
export interface Layer { f: Field; min: V; max: V; h: number; color: (x: number, y: number, z: number) => THREE.Color; weights?: (x: number, y: number, z: number) => [number, number][] }

/** Naive surface nets with normals taken from the field itself. */
export function sculpt(layers: Layer[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], index: number[] = [];
  for (const { f, min, max, h, color, weights } of layers) {
    const nx = Math.ceil((max[0] - min[0]) / h) + 2, ny = Math.ceil((max[1] - min[1]) / h) + 2, nz = Math.ceil((max[2] - min[2]) / h) + 2, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), B = 4;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const c = f(min[0] + (i + 1.5) * h, min[1] + (j + 1.5) * h, min[2] + (k + 1.5) * h), far = Math.abs(c) > h * 5.5;
      for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) v[at(ii, jj, kk)] = far ? c : f(min[0] + ii * h, min[1] + jj * h, min[2] + kk * h);
    }
    const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], s = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0; for (let q = 0; q < 8; q++) { s[q] = v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (s[q] < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of E) if (((mask >> a) & 1) !== ((mask >> b) & 1)) { const t = s[a] / (s[a] - s[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      const X = min[0] + (i + x / n) * h, Y = min[1] + (j + y / n) * h, Z = min[2] + (k + z / n) * h, e = h * 0.45;
      let gx = f(X + e, Y, Z) - f(X - e, Y, Z), gy = f(X, Y + e, Z) - f(X, Y - e, Z), gz = f(X, Y, Z + e) - f(X, Y, Z - e); const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
      id[at(i, j, k)] = pos.length / 3; pos.push(X, Y, Z); nor.push(gx, gy, gz); const c = color(X, Y, Z); col.push(c.r, c.g, c.b);
      if (weights) { const w = weights(X, Y, Z).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0) || 1; for (let q = 0; q < 4; q++) { si.push(w[q]?.[0] ?? 0); sw.push((w[q]?.[1] ?? 0) / sum); } }
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = v[at(i, j, k)] < 0;
      if (o !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o);
      if (o !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o);
      if (o !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (si.length) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  g.setIndex(index); return g;
}

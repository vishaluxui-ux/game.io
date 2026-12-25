import type { Building } from './building';
import { FLOOR as F } from './building';

// Each piece draws itself into the building at a local position and blocks the floor under it.
// Turn: 0 faces +z, 1 faces +x, 2 faces -z, 3 faces -x.
type Put = (b: Building, x: number, z: number, turn?: number, color?: string) => void;
/** Rotate a piece-local offset by quarter turns. */
const at = (x: number, z: number, t: number, lx: number, lz: number): [number, number] => [[x + lx, z + lz], [x + lz, z - lx], [x - lx, z - lz], [x - lz, z + lx]][t % 4] as [number, number];
const size = (t: number, w: number, d: number): [number, number] => (t % 2 ? [d, w] : [w, d]);
function piece(b: Building, x: number, z: number, t: number) {
  return (key: string, lx: number, y: number, lz: number, w: number, h: number, d: number, r = 0.04) => {
    const [px, pz] = at(x, z, t, lx, lz), [ww, dd] = size(t, w, d); b.inner.soft(key, px, F + y, pz, ww, h, dd, r);
  };
}
const block = (b: Building, x: number, z: number, t: number, w: number, d: number) => { const [ww, dd] = size(t, w, d); b.block(x, z, ww, dd); };

export const bed: Put = (b, x, z, t = 0, color = '#3f6f8f') => {
  const p = piece(b, x, z, t);
  p('wood:#7a5236', 0, 0.2, 0, 1.7, 0.26, 2.1); p('wood:#6b452c', 0, 0.62, -1.02, 1.8, 1.1, 0.1); p('fabric:#f5efe4', 0, 0.45, 0, 1.6, 0.28, 2, 0.1);
  p(`fabric:${color}`, 0, 0.55, 0.32, 1.68, 0.2, 1.42, 0.09); p(`fabric:#e9dcc3`, 0, 0.62, -0.32, 1.68, 0.1, 0.24, 0.05);
  for (const s of [-1, 1]) p('fabric:#ffffff', s * 0.4, 0.66, -0.7, 0.66, 0.18, 0.42, 0.08);
  block(b, x, z, t, 1.7, 2.1);
};
export const sofa: Put = (b, x, z, t = 0, color = '#b5573f') => {
  const p = piece(b, x, z, t), k = `fabric:${color}`;
  p(k, 0, 0.24, 0, 2.1, 0.34, 0.9, 0.08); p(k, 0, 0.6, -0.36, 2.1, 0.72, 0.24, 0.1); for (const s of [-1, 1]) { p(k, s * 0.98, 0.42, 0, 0.24, 0.62, 0.9, 0.1); p(k, s * 0.44, 0.46, 0.06, 0.84, 0.18, 0.74, 0.07); p('fabric:#ecd9a8', s * 0.66, 0.68, -0.12, 0.4, 0.38, 0.16, 0.07); }
  block(b, x, z, t, 2.1, 0.8);
};
export const table: Put = (b, x, z, t = 0, color = '#8a5f3e') => {
  const p = piece(b, x, z, t); p(`wood:${color}`, 0, 0.74, 0, 1.4, 0.07, 0.85); for (const i of [-1, 1]) for (const j of [-1, 1]) p(`wood:${color}`, i * 0.6, 0.36, j * 0.33, 0.08, 0.72, 0.08);
  p('solid:#f4efe6', 0.1, 0.8, 0, 0.26, 0.05, 0.26); b.inner.ball('solid:#c44b38', ...xyz(b, x, z, t, 0.05, 0.86, 0), 0.06); b.inner.ball('solid:#d99a34', ...xyz(b, x, z, t, 0.15, 0.86, 0.05), 0.06);
  block(b, x, z, t, 1.4, 0.8);
};
const xyz = (_b: Building, x: number, z: number, t: number, lx: number, y: number, lz: number): [number, number, number] => { const [a, c] = at(x, z, t, lx, lz); return [a, F + y, c]; };
export const chair: Put = (b, x, z, t = 0, color = '#a8744a') => {
  const p = piece(b, x, z, t), k = `wood:${color}`; p(k, 0, 0.45, 0, 0.44, 0.06, 0.44); p(k, 0, 0.78, -0.2, 0.42, 0.5, 0.05); for (const i of [-1, 1]) for (const j of [-1, 1]) p(k, i * 0.18, 0.22, j * 0.18, 0.045, 0.44, 0.045);
};
export const counter = (b: Building, x: number, z: number, t: number, w: number, color = '#e8e0d0', top = '#7b5a40') => {
  const p = piece(b, x, z, t); p(`wood:${color}`, 0, 0.44, 0, w, 0.88, 0.62, 0.02); p(`wood:${top}`, 0, 0.92, 0.02, w + 0.04, 0.06, 0.68, 0.02);
  const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) { const lx = -w / 2 + (i + 0.5) * w / n; p(`wood:${color}`, lx, 0.44, 0.315, w / n - 0.06, 0.74, 0.03, 0.01); p('metal:#c8a45a', lx + 0.12, 0.62, 0.345, 0.025, 0.12, 0.025, 0.01); }
  block(b, x, z, t, w, 0.6);
};
export const kitchen = (b: Building, x: number, z: number) => {
  counter(b, x, z, 0, 2.4); const p = piece(b, x, z, 0);
  p('metal:#aab2b6', -0.75, 0.95, 0.02, 0.62, 0.03, 0.5, 0.01); for (const [i, j] of [[-0.9, -0.1], [-0.6, -0.1], [-0.9, 0.14], [-0.6, 0.14]]) b.inner.tube('solid:#22262a', x + i, F + 0.975, z + j, 0.09, 0.09, 0.02);
  b.inner.tube('solid:#b5402f', x - 0.6, F + 1.05, z - 0.1, 0.12, 0.13, 0.15); p('metal:#c8ced0', 0.35, 0.955, 0.02, 0.5, 0.02, 0.4, 0.01); b.inner.tube('metal:#c8ced0', x + 0.35, F + 1.1, z - 0.18, 0.02, 0.02, 0.3);
  p('wood:#e8e0d0', 0, 1.95, -0.12, 2.4, 0.6, 0.36, 0.02); for (let i = 0; i < 4; i++) p('metal:#c8a45a', -0.9 + i * 0.6 + 0.2, 1.75, 0.07, 0.025, 0.1, 0.025, 0.01);
};
export const fridge: Put = (b, x, z, t = 0) => { const p = piece(b, x, z, t); p('metal:#d5dcdc', 0, 0.95, 0, 0.8, 1.86, 0.7, 0.05); p('solid:#8c979a', 0, 1.22, 0.352, 0.76, 0.015, 0.01, 0.004); p('metal:#8c979a', -0.3, 1.5, 0.38, 0.04, 0.4, 0.04, 0.02); p('metal:#8c979a', -0.3, 0.85, 0.38, 0.04, 0.5, 0.04, 0.02); block(b, x, z, t, 0.8, 0.7); };
export const desk: Put = (b, x, z, t = 0, color = '#9a6b45') => {
  const p = piece(b, x, z, t); p(`wood:${color}`, 0, 0.74, 0, 1.5, 0.06, 0.75); for (const s of [-1, 1]) p(`wood:${color}`, s * 0.68, 0.37, 0, 0.08, 0.74, 0.7);
  p('solid:#2b3238', 0, 1.1, -0.14, 0.62, 0.4, 0.04, 0.02); p('solid:#6fb0c9', 0, 1.1, -0.115, 0.56, 0.34, 0.01, 0.004); p('solid:#2b3238', 0, 0.84, -0.14, 0.08, 0.16, 0.06); p('solid:#e8e4dc', 0, 0.785, 0.14, 0.44, 0.02, 0.15, 0.01); p('solid:#f3eedf', 0.5, 0.79, 0.1, 0.22, 0.04, 0.3, 0.005);
  block(b, x, z, t, 1.5, 0.75);
};
export const shelf: Put = (b, x, z, t = 0, color = '#7c5538') => {
  const p = piece(b, x, z, t), books = ['#b5402f', '#2f6690', '#d99a34', '#4f7d4a', '#6a4c80', '#e8dcc0']; p(`wood:${color}`, 0, 0.95, -0.14, 1.2, 1.9, 0.04, 0.01); for (const s of [-1, 1]) p(`wood:${color}`, s * 0.6, 0.95, 0, 0.05, 1.9, 0.32, 0.01);
  for (let r = 0; r < 5; r++) { p(`wood:${color}`, 0, 0.06 + r * 0.45, 0, 1.2, 0.04, 0.32, 0.01); if (r < 4) for (let i = 0; i < 11; i++) if ((i * 7 + r * 3) % 9) p(`solid:${books[(i * 5 + r) % 6]}`, -0.5 + i * 0.1, 0.22 + r * 0.45 + ((i * r) % 3) * 0.015, 0, 0.07, 0.28 + ((i + r) % 3) * 0.03, 0.2, 0.005); }
  block(b, x, z, t, 1.2, 0.4);
};
export const lamp: Put = (b, x, z) => { b.inner.tube('metal:#6d5b45', x, F + 0.02, z, 0.16, 0.16, 0.04); b.inner.tube('metal:#6d5b45', x, F + 0.75, z, 0.02, 0.02, 1.45); b.inner.tube('lamp', x, F + 1.55, z, 0.24, 0.15, 0.3, 20); b.block(x, z, 0.3, 0.3); };
export const plant: Put = (b, x, z) => { b.inner.tube('solid:#b9674a', x, F + 0.2, z, 0.17, 0.23, 0.4, 16); b.inner.tube('wood:#6d5442', x, F + 0.7, z, 0.03, 0.025, 0.7); for (let i = 0; i < 22; i++) { const a = i * 2.4, h = 0.75 + (i % 7) * 0.12, r = 0.24 + (i % 3) * 0.07; b.inner.ball(`solid:${i % 2 ? '#4f8038' : '#64973f'}`, x + Math.cos(a) * r, F + h + 0.15, z + Math.sin(a) * r, 0.13, 0.35, 1, 0.8); } b.block(x, z, 0.4, 0.4); };
export const rug: Put = (b, x, z, _t = 0, color = '#a9483a') => { b.inner.box(`fabric:${color}`, x, F + 0.006, z, 2.6, 0.012, 1.8); b.inner.box('fabric:#ecd9a8', x, F + 0.01, z, 2.3, 0.012, 1.5); b.inner.box(`fabric:${color}`, x, F + 0.014, z, 2, 0.012, 1.2); };
export const art: Put = (b, x, z, t = 0) => { const p = piece(b, x, z, t); p('wood:#5c3d28', 0, 1.6, 0, 1.3, 0.9, 0.05, 0.01); p('solid:#8fc0cf', 0, 1.72, 0.03, 1.16, 0.5, 0.01, 0.002); p('solid:#e0a13a', 0.25, 1.75, 0.036, 0.22, 0.22, 0.01, 0.1); p('solid:#5f8a4a', 0, 1.36, 0.036, 1.16, 0.28, 0.01, 0.002); };
export const piano: Put = (b, x, z, t = 0) => { const p = piece(b, x, z, t); p('wood:#4a2c1e', 0, 0.62, -0.1, 1.5, 1.24, 0.42); p('wood:#4a2c1e', 0, 0.7, 0.22, 1.5, 0.12, 0.36); p('solid:#f7f2e8', 0, 0.77, 0.25, 1.36, 0.02, 0.24, 0.004); for (let i = 0; i < 14; i++) if (i % 7 !== 2 && i % 7 !== 6) p('solid:#1d1a18', -0.6 + i * 0.094, 0.79, 0.2, 0.045, 0.03, 0.14, 0.004); block(b, x, z, t, 1.5, 0.8); };
export const crib: Put = (b, x, z) => { for (const s of [-1, 1]) { b.inner.soft('wood:#efe4cf', x, F + 0.9, z + s * 0.36, 1.2, 0.06, 0.06); b.inner.soft('wood:#efe4cf', x + s * 0.6, F + 0.6, z, 0.06, 0.7, 0.78); for (let i = 0; i < 9; i++) b.inner.box('wood:#efe4cf', x - 0.5 + i * 0.125, F + 0.6, z + s * 0.36, 0.03, 0.6, 0.03); } b.inner.soft('fabric:#cfe0dc', x, F + 0.38, z, 1.14, 0.16, 0.68, 0.06); b.block(x, z, 1.2, 0.7); };
export const cafeTable: Put = (b, x, z) => { b.inner.tube('wood:#8a5f3e', x, F + 0.73, z, 0.42, 0.42, 0.05, 24); b.inner.tube('metal:#3a3f42', x, F + 0.36, z, 0.035, 0.035, 0.7); b.inner.tube('metal:#3a3f42', x, F + 0.02, z, 0.24, 0.24, 0.03, 20); b.inner.tube('solid:#ffffff', x + 0.12, F + 0.8, z, 0.035, 0.045, 0.08); b.block(x, z, 0.5, 0.5); };

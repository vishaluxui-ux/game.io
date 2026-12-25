import type { Joint } from './character';

export type PoseName = 'idle' | 'walk' | 'sit' | 'wave' | 'talk' | 'listen' | 'laugh' | 'drink' | 'hug' | 'give' | 'receive' | 'cook' | 'dance' | 'crouch' | 'hands' | 'kiss' | 'slowdance' | 'cuddle' | 'type' | 'sleep' | 'sad';
type R = [number, number, number];
export interface Pose { j: Partial<Record<Joint, R>>; y?: number; z?: number }

// Rotations in radians. An arm or leg swings forward with negative x; elbows bend with negative x and knees with positive x.
// "side" is 1 for the person who started the action and -1 for the other.
const s = Math.sin, c = Math.cos;
export function pose(name: PoseName, t: number, side: 1 | -1, seed: number): Pose {
  const breathe = s(t * 1.7 + seed) * 0.018;
  const rest: Pose['j'] = { spine: [breathe, 0, 0], head: [s(t * 0.6 + seed) * 0.03, s(t * 0.37 + seed * 2) * 0.12, 0], armL: [0.04 + breathe, 0, 0.1], armR: [0.04 + breathe, 0, -0.1], elbowL: [-0.18, 0, 0], elbowR: [-0.18, 0, 0], hips: [0, 0, s(t * 0.5 + seed) * 0.015] };
  const mix = (j: Pose['j'], y = 0, z = 0): Pose => ({ j: { ...rest, ...j }, y, z });
  switch (name) {
    case 'idle': return mix({});
    case 'walk': {
      const a = t * 8.4, k = s(a), up = Math.abs(c(a));
      return mix({ legL: [-k * 0.52, 0, 0], legR: [k * 0.52, 0, 0], kneeL: [Math.max(0, c(a)) * 0.85 + 0.08, 0, 0], kneeR: [Math.max(0, -c(a)) * 0.85 + 0.08, 0, 0], footL: [k * 0.25, 0, 0], footR: [-k * 0.25, 0, 0], armL: [k * 0.5, 0, 0.09], armR: [-k * 0.5, 0, -0.09], elbowL: [-0.4 + k * 0.15, 0, 0], elbowR: [-0.4 - k * 0.15, 0, 0], spine: [0.05, k * 0.09, 0], hips: [0, -k * 0.07, c(a) * 0.025], head: [-0.03, -k * 0.03, 0] }, up * 0.022 - 0.022);
    }
    case 'sit': return mix({ legL: [-1.5, 0, 0.09], legR: [-1.5, 0, -0.09], kneeL: [1.5, 0, 0], kneeR: [1.5, 0, 0], armL: [-0.5, 0, 0.05], armR: [-0.5, 0, -0.05], elbowL: [-0.7, 0, 0], elbowR: [-0.7, 0, 0] }, -0.42);
    case 'type': return mix({ legL: [-1.5, 0, 0.06], legR: [-1.5, 0, -0.06], kneeL: [1.5, 0, 0], kneeR: [1.5, 0, 0], armL: [-0.55, 0, -0.08], armR: [-0.55, 0, 0.08], elbowL: [-1.05 + s(t * 9) * 0.05, 0, 0], elbowR: [-1.05 - s(t * 10) * 0.05, 0, 0], head: [0.12, s(t * 0.8) * 0.1, 0] }, -0.42);
    case 'wave': return mix({ armR: [-0.25, 0, -2.5], elbowR: [-0.35, 0, s(t * 9) * 0.45], head: [0, 0, -0.08], spine: [0, 0, 0.04] });
    case 'talk': return mix({ armR: [-0.5 + s(t * 2.3) * 0.2, 0, -0.16], elbowR: [-1.2 + s(t * 3.1) * 0.35, 0, 0.1], armL: [-0.25 + s(t * 1.9 + 1) * 0.15, 0, 0.14], elbowL: [-0.8 + s(t * 2.7) * 0.3, 0, 0], head: [s(t * 3) * 0.06, s(t * 1.3) * 0.12, 0] });
    case 'listen': return mix({ head: [Math.max(0, s(t * 3.2)) * 0.13, 0, 0.07], armL: [-0.1, 0, 0.08], armR: [-0.55, 0, 0.12], elbowR: [-1.5, 0, 0.5] });
    case 'laugh': return mix({ spine: [-0.08 + s(t * 11) * 0.035, 0, 0], head: [-0.2 + s(t * 11) * 0.05, 0, 0], armL: [-0.55, 0, 0], elbowL: [-1.55, 0, -0.5], armR: [-0.35, 0, -0.18], elbowR: [-0.9, 0, 0] }, s(t * 11) * 0.007);
    case 'drink': { const sip = Math.max(0, s(t * 1.1 + (side > 0 ? 0 : 1.6))) ** 2; return mix({ armR: [-0.45 - sip * 0.85, 0, 0.06], elbowR: [-1.35 - sip * 0.75, 0, 0.22 * sip], handR: [0.25 + sip * 0.35, 0, 0], head: [-sip * 0.16, s(t * 0.8) * 0.08, 0], armL: [-0.08, 0, 0.1] }); }
    case 'hug': { const sway = s(t * 1.6) * 0.035, high = side > 0; return mix({ armL: [high ? -1.5 : -1.05, 0, high ? -0.12 : 0.1], armR: [high ? -1.5 : -1.05, 0, high ? 0.12 : -0.1], elbowL: [-0.15, 0, -1.25], elbowR: [-0.15, 0, 1.25], spine: [0.1, 0, sway], head: [0.12, side * 0.35, side * 0.22], hips: [0, 0, sway] }); }
    case 'kiss': { const near = Math.min(1, t / 0.9); return mix({ armL: [side > 0 ? -1.35 : -0.95, 0, -0.05], armR: [side > 0 ? -1.35 : -0.95, 0, 0.05], elbowL: [-0.2, 0, -1.15], elbowR: [-0.2, 0, 1.15], spine: [0.07 + near * 0.05, 0, 0], head: [side > 0 ? 0.08 : -0.1, 0, 0.2 * near], neck: [0.1 * near, 0, 0] }); }
    case 'slowdance': { const w = s(t * 1.2); return mix({ armL: side > 0 ? [-1.3, 0, 0.75] : [-1.35, 0, -0.1], elbowL: side > 0 ? [-0.55, 0, 0] : [-0.2, 0, -0.9], armR: side > 0 ? [-0.95, 0, 0] : [-1.3, 0, -0.75], elbowR: side > 0 ? [-0.2, 0, 1.1] : [-0.55, 0, 0], legL: [-Math.max(0, w) * 0.22, 0, 0.05], kneeL: [Math.max(0, w) * 0.4, 0, 0], legR: [-Math.max(0, -w) * 0.22, 0, -0.05], kneeR: [Math.max(0, -w) * 0.4, 0, 0], hips: [0, 0, w * 0.05], spine: [0.02, 0, -w * 0.03], head: [0.05, side * 0.25, 0.12] }); }
    case 'give': { const out = Math.min(1, t / 0.8); return mix({ armR: [-1.15 * out, 0, 0.05], elbowR: [-0.45, 0, 0], armL: [0.25, 0, 0.12], elbowL: [-0.5, 0, 0], spine: [0.07 * out, 0, 0], head: [0.05, 0, 0.06] }); }
    case 'receive': { const d = Math.min(1, Math.max(0, t - 0.7)); return mix({ armL: [-1.05 * d, 0, -0.1], armR: [-1.05 * d, 0, 0.1], elbowL: [-0.75 - d * 0.4, 0, 0], elbowR: [-0.75 - d * 0.4, 0, 0], head: [0.16 * d, 0, 0.1], spine: [-0.04 * d, 0, 0] }, Math.abs(s(t * 6)) * 0.018 * d); }
    case 'cook': return mix({ armR: [-0.85, 0, 0.1 + s(t * 5) * 0.12], elbowR: [-0.95 + c(t * 5) * 0.12, 0, 0], armL: [-0.7, 0, -0.05], elbowL: [-1, 0, 0], head: [0.24, s(t) * 0.2, 0], spine: [0.09, 0, 0] });
    case 'dance': { const b = t * 5.4 + seed, k = s(b), h = Math.abs(s(b)); return mix({ hips: [0, k * 0.2, k * 0.1], spine: [0.03, -k * 0.24, -k * 0.09], armL: [-1.15 - k * 0.55, 0, 0.55], elbowL: [-1.25, 0, 0], armR: [-1.15 + k * 0.55, 0, -0.55], elbowR: [-1.25, 0, 0], legL: [-Math.max(0, k) * 0.4, 0, 0.09], kneeL: [Math.max(0, k) * 0.7 + 0.12, 0, 0], legR: [-Math.max(0, -k) * 0.4, 0, -0.09], kneeR: [Math.max(0, -k) * 0.7 + 0.12, 0, 0], head: [s(b * 2) * 0.09, 0, k * 0.1] }, -0.02 + h * 0.03); }
    case 'crouch': return mix({ legL: [-1.75, 0, 0.12], legR: [-0.55, 0, -0.1], kneeL: [2.0, 0, 0], kneeR: [1.95, 0, 0], footL: [-0.25, 0, 0], footR: [0.4, 0, 0], spine: [0.38, 0, 0], armR: [-1.0 + s(t * 4) * 0.12, 0, 0.05], elbowR: [-0.35, 0, 0], armL: [-0.7, 0, 0], elbowL: [-0.7, 0, 0], head: [0.1, 0, 0] }, -0.5);
    // Side by side: the inner arm reaches for the other person.
    case 'hands': return mix(side > 0 ? { armL: [-0.12 + s(t * 1.5) * 0.12, 0, 0.36], elbowL: [-0.12, 0, 0], head: [0, 0.5, 0] } : { armR: [-0.12 + s(t * 1.5) * 0.12, 0, -0.36], elbowR: [-0.12, 0, 0], head: [0, -0.5, 0] });
    case 'cuddle': return mix(side > 0 ? { armL: [-0.3, 0, 1.25], elbowL: [-0.4, 0, 0.3], head: [0.05, 0.3, -0.28], spine: [0, 0, -0.09], armR: [-0.75, 0, 0.35], elbowR: [-1.1, 0, 0] } : { head: [0.08, 0, 0.42], spine: [0.02, 0, 0.13], armR: [-0.5, 0, -0.2], elbowR: [-1.1, 0, 0], armL: [-0.75, 0, -0.3], elbowL: [-1.1, 0, 0] });
    case 'sleep': return mix({ hips: [-Math.PI / 2, 0, 0], armL: [0, 0, 0.15], armR: [-0.5, 0, 0.2], elbowR: [-1.4, 0, 0.5], head: [0.15, 0.5, 0], legL: [0.05, 0, 0.05], legR: [-0.2, 0, -0.05], kneeR: [0.4, 0, 0] }, -0.16);
    case 'sad': return mix({ head: [0.4, 0, 0], spine: [0.16, 0, 0], armL: [-0.1, 0, 0.03], armR: [-0.1, 0, -0.03] });
  }
}
/** Where the second person stands, seen from the first: in front, or beside. */
export const PAIR: Record<string, { a: PoseName; b: PoseName; gap: number; beside?: boolean; time: number; prop?: 'cup' | 'flower' | 'gift' | 'spoon'; both?: boolean }> = {
  wave: { a: 'wave', b: 'wave', gap: 1.5, time: 2.2 }, talk: { a: 'talk', b: 'listen', gap: 1.05, time: 3.6 }, laugh: { a: 'talk', b: 'laugh', gap: 1.05, time: 3.8 },
  drink: { a: 'drink', b: 'drink', gap: 1.1, time: 5.5, prop: 'cup', both: true }, hug: { a: 'hug', b: 'hug', gap: 0.31, time: 3.6 }, give: { a: 'give', b: 'receive', gap: 0.95, time: 3.4, prop: 'flower' },
  gift: { a: 'give', b: 'receive', gap: 0.95, time: 3.6, prop: 'gift' }, cook: { a: 'cook', b: 'cook', gap: 0.85, beside: true, time: 5, prop: 'spoon', both: true }, dance: { a: 'dance', b: 'dance', gap: 1.25, time: 5.5 },
  walkpet: { a: 'crouch', b: 'crouch', gap: 1.3, time: 4.2 }, hands: { a: 'hands', b: 'hands', gap: 0.62, beside: true, time: 4 }, kiss: { a: 'kiss', b: 'kiss', gap: 0.33, time: 3.4 },
  slowdance: { a: 'slowdance', b: 'slowdance', gap: 0.42, time: 6.5 }, cuddle: { a: 'cuddle', b: 'cuddle', gap: 0.34, beside: true, time: 4.5 },
};

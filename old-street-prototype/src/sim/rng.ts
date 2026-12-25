/** Small seeded generator (mulberry32). The state lives in the save, so a saved day replays the same. */
export function next(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (h: { rng: number }, a: number, b: number) => a + next(h) * (b - a);
export const int = (h: { rng: number }, a: number, b: number) => Math.floor(range(h, a, b + 1));
export const pick = <T>(h: { rng: number }, list: readonly T[]): T => list[Math.floor(next(h) * list.length)];

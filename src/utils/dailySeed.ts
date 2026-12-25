import { CHALLENGE_TEMPLATES } from '../data/challenges';
import type { DailyChallenge } from '../game/types';

const DAY_MS = 86_400_000;

/** The UTC date that counts as Day #001. */
export const LAUNCH_DATE_KEY = '20261225';

/** Today's date in UTC as YYYYMMDD, so every player shares the same day. */
export function utcDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10).replaceAll('-', '');
}

/** Whole days since 1 January 1970 for a YYYYMMDD key. */
export function dayIndex(dateKey: string): number {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(4, 6));
  const day = Number(dateKey.slice(6, 8));
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** The "Day #" number shown in the top bar. */
export function dayNumber(dateKey: string): number {
  return Math.max(1, dayIndex(dateKey) - dayIndex(LAUNCH_DATE_KEY) + 1);
}

/** Milliseconds left until the next challenge, at midnight UTC. */
export function msUntilReset(now: Date = new Date()): number {
  return DAY_MS - (now.getTime() % DAY_MS);
}

/** FNV-1a: turns a string into a 32-bit seed. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32: a small PRNG. The same seed always gives the same numbers, each from 0 up to 1. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function pick<T>(rng: () => number, list: readonly T[]): T {
  const item = list[Math.floor(rng() * list.length)];
  if (item === undefined) throw new Error('Cannot pick from an empty list');
  return item;
}

/**
 * The challenge for one UTC date. It depends only on the date and the template list,
 * so all players get the same one with no server. Editing the templates changes past and future days.
 */
export function getDailyChallenge(dateKey: string = utcDateKey()): DailyChallenge {
  const rng = createRng(hashSeed(`blockzero:${dateKey}`));
  const template = pick(rng, CHALLENGE_TEMPLATES);
  const tier = pick(rng, template.tiers);
  return {
    dateKey,
    templateId: template.id,
    title: template.title,
    objective: template.objective(tier.target),
    goal: template.goal,
    target: tier.target,
    moodFloor: template.moodFloor,
    reward: tier.reward,
  };
}

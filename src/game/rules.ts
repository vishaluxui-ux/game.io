import { getCareer } from '../data/characterOptions';
import type { Character, MoodBuff, NeedId, Needs, Streak, TraitId } from './types';
import { NEED_IDS } from './types';
import { dayIndex } from '../utils/dailySeed';

/** One real second at 1x speed moves the in-game clock one minute, so a game day lasts 24 minutes. */
export const CLOCK_MINUTES_PER_SECOND = 1;
export const MINUTES_PER_DAY = 1440;

/** Points lost per real minute at 1x speed, before traits. */
export const BASE_DECAY: Needs = { energy: 2.2, hunger: 3, hygiene: 1.8, fun: 2.2, social: 1.6, comfort: 1.8 };

const NIGHT_STARTS = 20 * 60;
const NIGHT_ENDS = 5 * 60;

/** Minimalist gets the full effect up to 20 items, fading to none at 40. */
const MINIMAL_ITEMS = 20;
const CLUTTERED_ITEMS = 40;

const has = (character: Character, trait: TraitId) => character.traits.includes(trait);

export const clampNeed = (value: number) => Math.min(100, Math.max(0, value));

export const isNight = (clockMinutes: number) => clockMinutes >= NIGHT_STARTS || clockMinutes < NIGHT_ENDS;

export interface DecayContext {
  character: Character;
  clockMinutes: number;
  furnitureCount: number;
}

/** Points per minute that a need loses right now, with traits applied. */
export function decayPerMinute(need: NeedId, { character, clockMinutes, furnitureCount }: DecayContext): number {
  const base = BASE_DECAY[need];
  switch (need) {
    case 'energy':
      return has(character, 'night-owl') && isNight(clockMinutes) ? base * 0.7 : base;
    case 'fun':
      return has(character, 'workaholic') ? base * 1.15 : base;
    case 'social':
      return has(character, 'social-butterfly') ? base * 0.65 : base;
    case 'comfort': {
      if (!has(character, 'minimalist')) return base;
      const clutter = (furnitureCount - MINIMAL_ITEMS) / (CLUTTERED_ITEMS - MINIMAL_ITEMS);
      return base * (0.4 + 0.6 * Math.min(1, Math.max(0, clutter)));
    }
    default:
      return base;
  }
}

/** How fast desk work goes. 1.2 means a shift finishes in 1/1.2 of the usual time. */
export function workSpeed(character: Character, clockMinutes: number): number {
  const bonus = has(character, 'night-owl') && isNight(clockMinutes) ? 1.2 : 1;
  return getCareer(character.career).workSpeed * bonus;
}

/** Cash for one finished shift. Each level above 1 adds 5%. */
export function shiftPay(character: Character, level: number): number {
  const trait = has(character, 'workaholic') ? 1.25 : 1;
  return Math.round(getCareer(character.career).pay * (1 + 0.05 * (level - 1)) * trait);
}

export const sleepRecovery = (character: Character) => (has(character, 'early-bird') ? 1.25 : 1);

/** Multiplies both the Hunger and the Mood boost of a fresh meal. */
export const freshMealBonus = (character: Character) => (has(character, 'foodie') ? 1.3 : 1);

export const neighborVisitGems = (character: Character) => (has(character, 'social-butterfly') ? 3 : 1);

/** Overall Mood, 0 to 100: the average need, pulled down by any critical one, plus temporary boosts. */
export function moodOf(needs: Needs, buffs: readonly MoodBuff[]): number {
  const average = NEED_IDS.reduce((sum, id) => sum + needs[id], 0) / NEED_IDS.length;
  const critical = NEED_IDS.filter((id) => needs[id] < 15).length;
  const boost = buffs.reduce((sum, buff) => sum + buff.amount, 0);
  return clampNeed(average - critical * 8 + boost);
}

export type MoodBand = 'good' | 'warning' | 'critical';

/** Drives the color of the diamond above the character. */
export const moodBand = (mood: number): MoodBand => (mood >= 60 ? 'good' : mood >= 30 ? 'warning' : 'critical');

export function moodLabel(mood: number): string {
  if (mood >= 80) return 'Inspired';
  if (mood >= 60) return 'Happy';
  if (mood >= 45) return 'Okay';
  if (mood >= 30) return 'Tense';
  return 'Miserable';
}

/** Level n needs 100 * n XP to pass, so the levels get gradually longer. */
export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  let level = 1;
  let into = xp;
  while (into >= level * 100) {
    into -= level * 100;
    level++;
  }
  return { level, into, needed: level * 100 };
}

/** The streak to show: it stays alive until a whole UTC day passes without a finished challenge. */
export function currentStreak(streak: Streak, today: string): number {
  if (!streak.lastCompleted) return 0;
  return dayIndex(today) - dayIndex(streak.lastCompleted) <= 1 ? streak.count : 0;
}

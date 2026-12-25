import { AGE_RATE_OLD, AGE_RATE_YOUNG, DAYS_PER_YEAR, DEATH_MAX, DEATH_MIN, OLD_AGE } from './config';

const YOUNG = AGE_RATE_YOUNG / DAYS_PER_YEAR;
const OLD = AGE_RATE_OLD / DAYS_PER_YEAR;

/** Age after some real days, switching speed exactly at 60. */
export function ageAfter(age: number, days: number): number {
  if (age >= OLD_AGE) return age + days * OLD;
  const daysToSixty = (OLD_AGE - age) / YOUNG;
  if (days <= daysToSixty) return age + days * YOUNG;
  return OLD_AGE + (days - daysToSixty) * OLD;
}

/** Real days until a character of this age reaches a target age. */
export function daysUntil(age: number, target: number): number {
  if (target <= age) return 0;
  const young = Math.max(0, Math.min(target, OLD_AGE) - age) / YOUNG;
  const old = Math.max(0, target - Math.max(age, OLD_AGE)) / OLD;
  return young + old;
}

/** Shortest and longest real years left to live. */
export function yearsLeft(age: number): [number, number] {
  return [daysUntil(age, DEATH_MIN) / DAYS_PER_YEAR, daysUntil(age, DEATH_MAX) / DAYS_PER_YEAR];
}

/** Pets keep the young rate all their lives. */
export const petAgeAfter = (age: number, days: number) => age + days * YOUNG;

export function lifeStage(age: number): 'baby' | 'toddler' | 'child' | 'teen' | 'adult' | 'elder' {
  if (age < 1) return 'baby';
  if (age < 4) return 'toddler';
  if (age < 13) return 'child';
  if (age < 18) return 'teen';
  return age < 65 ? 'adult' : 'elder';
}

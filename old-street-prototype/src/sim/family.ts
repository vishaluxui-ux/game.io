import { ADULT, DEATH_MAX, DEATH_MIN } from './config';
import { int, pick, range } from './rng';
import type { Gender, HairStyle, Looks, Person, Relation } from './types';

export const RELATIONS: { id: Relation; label: string; gender: Gender; min: number; max: number }[] = [
  // min and max are the allowed age gap to the player: member age minus player age.
  { id: 'mother', label: 'Mother', gender: 'woman', min: 16, max: 55 },
  { id: 'father', label: 'Father', gender: 'man', min: 16, max: 65 },
  { id: 'parent', label: 'Parent', gender: 'nonbinary', min: 16, max: 65 },
  { id: 'stepmother', label: 'Stepmother', gender: 'woman', min: 5, max: 65 },
  { id: 'stepfather', label: 'Stepfather', gender: 'man', min: 5, max: 65 },
  { id: 'guardian', label: 'Guardian', gender: 'nonbinary', min: 5, max: 70 },
  { id: 'grandmother', label: 'Grandmother', gender: 'woman', min: 32, max: 78 },
  { id: 'grandfather', label: 'Grandfather', gender: 'man', min: 32, max: 78 },
  { id: 'sister', label: 'Sister', gender: 'woman', min: -30, max: 30 },
  { id: 'brother', label: 'Brother', gender: 'man', min: -30, max: 30 },
  { id: 'sibling', label: 'Sibling', gender: 'nonbinary', min: -30, max: 30 },
  { id: 'aunt', label: 'Aunt', gender: 'woman', min: -10, max: 60 },
  { id: 'uncle', label: 'Uncle', gender: 'man', min: -10, max: 60 },
  { id: 'cousin', label: 'Cousin', gender: 'nonbinary', min: -40, max: 40 },
  { id: 'daughter', label: 'Daughter', gender: 'woman', min: -80, max: -16 },
  { id: 'son', label: 'Son', gender: 'man', min: -80, max: -16 },
];
const TYPICAL: Partial<Record<Relation, number>> = {
  mother: 28, father: 30, parent: 29, stepmother: 27, stepfather: 30, guardian: 30, grandmother: 50, grandfather: 52,
  sister: -6, brother: 4, sibling: 2, aunt: 25, uncle: 27, cousin: 1, daughter: -20, son: -20,
};
export const relationLabel = (r?: Relation) =>
  RELATIONS.find((x) => x.id === r)?.label ?? (r === 'child' ? 'Child' : 'Relative');
export const typicalAge = (r: Relation, playerAge: number) =>
  Math.max(0, Math.min(79, playerAge + (TYPICAL[r] ?? 0)));

/** A plain reason why this age does not fit, or null when it does. */
export function ageProblem(r: Relation, age: number, playerAge: number): string | null {
  const rule = RELATIONS.find((x) => x.id === r);
  if (!Number.isFinite(age) || age < 0 || age > 79) return 'Choose an age from 0 to 79.';
  if (!rule) return null;
  const lo = Math.max(0, playerAge + rule.min), hi = Math.min(79, playerAge + rule.max);
  if (hi < 0 || lo > hi) return `You are too young to have a ${rule.label.toLowerCase()}.`;
  if (age < lo || age > hi) return `A ${rule.label.toLowerCase()} should be ${lo} to ${hi} when you are ${Math.floor(playerAge)}.`;
  return null;
}

const HAIR: Record<Gender, HairStyle[]> = {
  woman: ['long', 'bob', 'bun', 'curls'], man: ['crop', 'crop', 'curls', 'bald'], nonbinary: ['bob', 'crop', 'curls', 'long'],
};
export function randomLooks(h: { rng: number }, gender: Gender, tone?: number, age = 30): Looks {
  return {
    tone: tone ?? int(h, 1, 10),
    hair: age < 3 ? 'crop' : pick(h, HAIR[gender]),
    hairColor: age > 62 ? int(h, 6, 7) : int(h, 0, (tone ?? 5) > 6 ? 2 : 5),
    top: gender === 'woman' ? pick(h, ['tee', 'shirt', 'dress'] as const) : pick(h, ['tee', 'shirt'] as const),
    topColor: int(h, 0, 7),
    legColor: pick(h, [3, 6, 2, 5]),
  };
}

/** A child's tone falls between the parents' tones. */
export function childTone(h: { rng: number }, a: number, b: number) {
  return int(h, Math.min(a, b), Math.max(a, b));
}

export function makePerson(h: { rng: number; nextId: number }, p: Partial<Person> & Pick<Person, 'name' | 'gender' | 'age'>): Person {
  return {
    id: `p${h.nextId++}`,
    deathAge: Math.max(range(h, DEATH_MIN, DEATH_MAX), p.age + 1),
    looks: p.looks ?? randomLooks(h, p.gender, undefined, p.age),
    alive: true,
    care: 50,
    ...p,
  };
}
export const isAdult = (p: { age: number }) => p.age >= ADULT;

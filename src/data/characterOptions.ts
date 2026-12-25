import type { Accessory, CareerId, Character, HairStyle, Pronouns, TraitId } from '../game/types';
import { pick } from '../utils/dailySeed';

export const NAME_MAX = 20;
export const AGE_MIN = 18;
export const AGE_MAX = 65;

export const PRONOUNS: readonly Pronouns[] = ['He/Him', 'She/Her', 'They/Them'];

export interface Career {
  id: CareerId;
  title: string;
  /** Cash per finished shift at level 1. */
  pay: number;
  /** 1 is normal. Higher finishes each shift sooner. */
  workSpeed: number;
  blurb: string;
}

export const CAREERS: readonly Career[] = [
  { id: 'ui-animator', title: 'Junior UI Animator', pay: 120, workSpeed: 1, blurb: 'Steady pay at a steady pace' },
  { id: 'freelance-dev', title: 'Freelance Dev', pay: 150, workSpeed: 0.85, blurb: 'Best pay, longer shifts' },
  { id: 'indie-musician', title: 'Indie Musician', pay: 90, workSpeed: 1.3, blurb: 'Small pay, quick sessions' },
  { id: 'coffee-roaster', title: 'Coffee Roaster', pay: 105, workSpeed: 1.15, blurb: 'Fair pay, brisk shifts' },
];

export interface Trait {
  id: TraitId;
  name: string;
  effect: string;
}

export const TRAITS_REQUIRED = 2;

export const TRAITS: readonly Trait[] = [
  { id: 'night-owl', name: 'Night Owl', effect: '+20% work speed at night, and Energy drains slower late' },
  { id: 'workaholic', name: 'Workaholic', effect: '+25% cash per shift, but Fun drains slightly faster' },
  { id: 'foodie', name: 'Foodie', effect: '+30% Hunger and Mood boost from fresh meals' },
  { id: 'minimalist', name: 'Minimalist', effect: 'Comfort stays higher with fewer furniture items' },
  { id: 'social-butterfly', name: 'Social Butterfly', effect: 'Social drains slower, and neighbor visits give bonus Gems' },
  { id: 'early-bird', name: 'Early Bird', effect: '+25% Energy recovery from sleep' },
];

export const SKIN_TONES = ['#F6E0CF', '#EBC4A4', '#D9A47C', '#C08457', '#A0673F', '#7B4A2D', '#563220', '#3A2218'] as const;
export const HAIR_COLORS = ['#1C1917', '#3F2A1D', '#6B4226', '#A8683A', '#D9B168', '#B23A2E', '#9CA3AF', '#4F6BD8'] as const;
export const TOP_COLORS = ['#EAB308', '#E4572E', '#0E9F9A', '#3B82F6', '#8B5CF6', '#EC7FA9', '#F1F5F9', '#334155'] as const;
export const PANTS_COLORS = ['#1E3A5F', '#374151', '#7A6A53', '#4B5D3A', '#111827', '#8A4B3A'] as const;

export const HAIR_STYLES: readonly { id: HairStyle; name: string }[] = [
  { id: 'messy', name: 'Short messy' },
  { id: 'fade', name: 'Fade' },
  { id: 'long', name: 'Long' },
  { id: 'curly', name: 'Curly' },
  { id: 'bob', name: 'Bob' },
  { id: 'bun', name: 'Bun' },
];

export const ACCESSORIES: readonly { id: Accessory; name: string }[] = [
  { id: 'glasses', name: 'Glasses' },
  { id: 'headphones', name: 'Headphones' },
];

export const DEFAULT_CHARACTER: Character = {
  name: 'Aarav',
  age: 26,
  pronouns: 'He/Him',
  career: 'ui-animator',
  skinTone: '#C08457',
  hairStyle: 'messy',
  hairColor: '#1C1917',
  topColor: '#EAB308',
  pantsColor: '#1E3A5F',
  accessories: [],
  traits: ['night-owl', 'workaholic'],
};

const RANDOM_NAMES = [
  'Aarav', 'Meera', 'Kabir', 'Zoya', 'Ishaan', 'Tara', 'Leo', 'Maya', 'Noah', 'Ines', 'Kenji', 'Amara', 'Sol', 'Robin',
] as const;

export function getCareer(id: CareerId): Career {
  const found = CAREERS.find((career) => career.id === id);
  if (!found) throw new Error(`Unknown career: ${id}`);
  return found;
}

export function getTrait(id: TraitId): Trait {
  const found = TRAITS.find((trait) => trait.id === id);
  if (!found) throw new Error(`Unknown trait: ${id}`);
  return found;
}

/** For the dice button in the character creator. */
export function randomCharacter(rng: () => number = Math.random): Character {
  const first = pick(rng, TRAITS).id;
  const second = pick(rng, TRAITS.filter((trait) => trait.id !== first)).id;
  return {
    name: pick(rng, RANDOM_NAMES),
    age: AGE_MIN + Math.floor(rng() * (AGE_MAX - AGE_MIN + 1)),
    pronouns: pick(rng, PRONOUNS),
    career: pick(rng, CAREERS).id,
    skinTone: pick(rng, SKIN_TONES),
    hairStyle: pick(rng, HAIR_STYLES).id,
    hairColor: pick(rng, HAIR_COLORS),
    topColor: pick(rng, TOP_COLORS),
    pantsColor: pick(rng, PANTS_COLORS),
    accessories: ACCESSORIES.filter(() => rng() < 0.3).map((accessory) => accessory.id),
    traits: [first, second],
  };
}

const oneOf = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** Makes any input a valid character: used for the form and for loading old or damaged saves. */
export function cleanCharacter(input: Partial<Character>): Character {
  const base = DEFAULT_CHARACTER;
  const name = typeof input.name === 'string' ? [...input.name.trim()].slice(0, NAME_MAX).join('').trim() : '';
  const age = Number.isFinite(input.age) ? Math.round(input.age as number) : base.age;
  const traits = [...new Set(Array.isArray(input.traits) ? input.traits : [])].filter((id) =>
    TRAITS.some((trait) => trait.id === id),
  );
  const accessories = Array.isArray(input.accessories) ? input.accessories : [];
  const [first, second] = traits;
  return {
    name: name || base.name,
    age: Math.min(AGE_MAX, Math.max(AGE_MIN, age)),
    pronouns: oneOf(input.pronouns, PRONOUNS, base.pronouns),
    career: oneOf(input.career, CAREERS.map((career) => career.id), base.career),
    skinTone: oneOf(input.skinTone, SKIN_TONES, base.skinTone),
    hairStyle: oneOf(input.hairStyle, HAIR_STYLES.map((style) => style.id), base.hairStyle),
    hairColor: oneOf(input.hairColor, HAIR_COLORS, base.hairColor),
    topColor: oneOf(input.topColor, TOP_COLORS, base.topColor),
    pantsColor: oneOf(input.pantsColor, PANTS_COLORS, base.pantsColor),
    accessories: ACCESSORIES.map((entry) => entry.id).filter((id) => accessories.includes(id)),
    traits: first && second && traits.length === TRAITS_REQUIRED ? [first, second] : base.traits,
  };
}

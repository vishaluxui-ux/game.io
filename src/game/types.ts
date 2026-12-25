export const NEED_IDS = ['energy', 'hunger', 'hygiene', 'fun', 'social', 'comfort'] as const;
export type NeedId = (typeof NEED_IDS)[number];
/** Each need runs from 0 (critical) to 100 (full). A full Hunger bar means well fed. */
export type Needs = Record<NeedId, number>;

export type Pronouns = 'He/Him' | 'She/Her' | 'They/Them';
export type CareerId = 'ui-animator' | 'freelance-dev' | 'indie-musician' | 'coffee-roaster';
export type HairStyle = 'messy' | 'fade' | 'long' | 'curly' | 'bob' | 'bun';
export type Accessory = 'glasses' | 'headphones';
export type TraitId =
  | 'night-owl'
  | 'workaholic'
  | 'foodie'
  | 'minimalist'
  | 'social-butterfly'
  | 'early-bird';

export interface Character {
  name: string;
  age: number;
  pronouns: Pronouns;
  career: CareerId;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  topColor: string;
  pantsColor: string;
  accessories: Accessory[];
  traits: [TraitId, TraitId];
}

export type ActionId =
  | 'cook'
  | 'eat'
  | 'snack'
  | 'coffee'
  | 'work'
  | 'read'
  | 'guitar'
  | 'sleep'
  | 'shower'
  | 'toilet'
  | 'wash'
  | 'relax'
  | 'socialize';

export type FurnitureCategory = 'desk' | 'living' | 'kitchen' | 'bedroom' | 'bathroom' | 'decor';

/** solid blocks walking, rug lies flat, top stands on a solid item that has a surface. */
export type FurnitureLayer = 'solid' | 'rug' | 'top';

/** Quarter turns. Odd values swap the item's width and depth. */
export type Rotation = 0 | 1 | 2 | 3;

export interface CatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  price: number;
  /** Tiles along x and y at rotation 0. */
  size: readonly [width: number, depth: number];
  /** Height in tile units, for the renderer. */
  height: number;
  color: string;
  layer: FurnitureLayer;
  hasSurface?: boolean;
  actions: readonly ActionId[];
}

export interface PlacedItem {
  uid: string;
  catalogId: string;
  x: number;
  y: number;
  rotation: Rotation;
}

export type FloorType = 'wood' | 'kitchen-tile' | 'bath-tile' | 'deck';

/**
 * A thin wall inside the room, on the line between two rows of tiles.
 * axis "x" stands on the line x = at and runs from y = from to y = to. Axis "y" is the other way round.
 */
export interface Partition {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  height: number;
}

export interface RoomLayout {
  size: number;
  /** floor[y][x]. The two walls stand behind row y = 0 and column x = 0. */
  floor: FloorType[][];
  partitions: Partition[];
  spawn: { x: number; y: number };
  items: PlacedItem[];
}

export interface QueuedTask {
  id: number;
  action: ActionId;
  /** The furniture the task happens at. */
  itemUid: string;
  /** A task waits its turn, then the character walks to it, then it is active. */
  status: 'waiting' | 'active';
  elapsed: number;
  duration: number;
}

export interface MoodBuff {
  label: string;
  amount: number;
  secondsLeft: number;
}

export interface Reward {
  cash: number;
  gems: number;
  xp: number;
}

/** What a challenge counts: finished actions of one kind, or cash earned from work. */
export type ChallengeGoal = ActionId | 'earn';

export interface DailyChallenge {
  dateKey: string;
  templateId: string;
  title: string;
  objective: string;
  goal: ChallengeGoal;
  target: number;
  /** Progress only counts while Mood is at least this high. */
  moodFloor?: number;
  reward: Reward;
}

export interface DailyProgress {
  dateKey: string;
  progress: number;
  completed: boolean;
}

export interface Streak {
  count: number;
  /** YYYYMMDD of the last finished challenge, or null before the first one. */
  lastCompleted: string | null;
}

export type GameSpeed = 1 | 2 | 3;

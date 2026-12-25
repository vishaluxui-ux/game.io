export type Gender = 'woman' | 'man' | 'nonbinary';
export type Interest = 'women' | 'men' | 'everyone' | 'friends';
export type HairStyle = 'crop' | 'long' | 'bob' | 'bun' | 'curls' | 'bald';
export type Top = 'tee' | 'shirt' | 'dress';
export type Stage = 'stranger' | 'friend' | 'dating' | 'partner' | 'home';

export interface Looks {
  tone: number; // 1 to 10
  hair: HairStyle;
  hairColor: number;
  top: Top;
  topColor: number;
  legColor: number;
}

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  age: number; // game years, fractional
  deathAge: number;
  looks: Looks;
  /** Who this person is to the player, for family members. */
  relation?: Relation;
  alive: boolean;
  /** Left for the countryside under the gentle setting instead of dying. */
  retired?: boolean;
  /** 0 to 100. How cared-for a family member feels, or a child's skills. */
  care: number;
}

export type Relation =
  | 'mother' | 'father' | 'parent' | 'stepmother' | 'stepfather' | 'guardian'
  | 'grandmother' | 'grandfather' | 'sister' | 'brother' | 'sibling' | 'aunt' | 'uncle' | 'cousin'
  | 'daughter' | 'son' | 'child' | 'relative';

export interface Neighbour extends Person {
  interest: Interest;
  likes: string[]; // interaction ids
  job: string;
  bio: string;
}

export interface Bond {
  points: number; // 0 to 100
  days: number; // different days spent together
  lastDay: number;
  activities: number; // accepted shared activities, for making friends
  friend: boolean;
  stage: Stage;
  today: Record<string, number>; // interaction id -> times today
  chatOpen: boolean;
  invited: number; // day of an invitation they sent, or -1
}

export interface Pet {
  kind: 'cat' | 'dog';
  name: string;
  age: number;
  deathAge: number;
  coat: number;
  love: number;
  fedDay: number;
  playedDay: number;
}

export interface AlbumEntry { day: number; text: string }

export interface Week {
  earned: number; bills: number; fun: number; saved: number;
}

export interface GameState {
  version: 1;
  rng: number;
  day: number; // 0 is a Monday
  player: Person;
  country: string;
  interest: Interest;
  gentle: boolean;
  family: Person[];
  neighbours: Neighbour[];
  bonds: Record<string, Bond>;
  partnerId: string | null;
  wallet: number;
  jar: number;
  sharedJar: number;
  energy: number;
  worked: boolean;
  ate: boolean;
  coffeeToday: boolean;
  partied: boolean;
  career: { level: number; xp: number };
  pet: Pet | null;
  furniture: string[];
  babyDue: number; // day, or -1
  week: Week;
  inbox: string[];
  album: AlbumEntry[];
  generation: number;
  nextId: number;
}

/** Things that happened during a night, for the UI to show. */
export type Event =
  | { kind: 'note'; text: string }
  | { kind: 'week'; week: Week; wallet: number; jar: number }
  | { kind: 'farewell'; text: string; who: string }
  | { kind: 'baby' }
  | { kind: 'player-end'; text: string };

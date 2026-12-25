import type { ChallengeGoal, Reward } from '../game/types';

export interface ChallengeTemplate {
  id: string;
  title: string;
  goal: ChallengeGoal;
  moodFloor?: number;
  objective: (target: number) => string;
  /** Harder targets pay more. The daily seed picks one. */
  tiers: readonly { target: number; reward: Reward }[];
}

const tier = (target: number, cash: number, gems: number, xp: number) => ({
  target,
  reward: { cash, gems, xp },
});

export const CHALLENGE_TEMPLATES: readonly ChallengeTemplate[] = [
  {
    id: 'monsoon-wfh',
    title: 'Monsoon WFH',
    goal: 'cook',
    moodFloor: 75,
    objective: (n) => `Keep Mood above 75% & cook ${n} fresh meals today`,
    tiers: [tier(2, 100, 3, 50), tier(3, 150, 5, 75)],
  },
  {
    id: 'deadline-day',
    title: 'Deadline Day',
    goal: 'work',
    objective: (n) => `Finish ${n} work shifts at the desk today`,
    tiers: [tier(3, 120, 3, 60), tier(4, 180, 5, 80)],
  },
  {
    id: 'rent-week',
    title: 'Rent Week',
    goal: 'earn',
    objective: (n) => `Earn $${n} from work today`,
    tiers: [tier(400, 100, 4, 60), tier(600, 160, 6, 90)],
  },
  {
    id: 'flow-state',
    title: 'Flow State',
    goal: 'work',
    moodFloor: 70,
    objective: (n) => `Finish ${n} work shifts with Mood above 70% today`,
    tiers: [tier(2, 120, 4, 60), tier(3, 170, 6, 85)],
  },
  {
    id: 'open-house',
    title: 'Open House',
    goal: 'socialize',
    objective: (n) => `Catch up with friends or neighbors ${n} times today`,
    tiers: [tier(3, 100, 4, 50), tier(4, 140, 5, 70)],
  },
  {
    id: 'unplugged',
    title: 'Unplugged Evening',
    goal: 'read',
    objective: (n) => `Read ${n} times at the bookshelf today`,
    tiers: [tier(2, 90, 3, 45), tier(3, 130, 4, 65)],
  },
  {
    id: 'balcony-gig',
    title: 'Balcony Gig',
    goal: 'guitar',
    objective: (n) => `Play the guitar ${n} times today`,
    tiers: [tier(3, 110, 3, 55), tier(4, 150, 5, 75)],
  },
  {
    id: 'slow-sunday',
    title: 'Slow Sunday',
    goal: 'relax',
    moodFloor: 60,
    objective: (n) => `Relax ${n} times with Mood above 60% today`,
    tiers: [tier(3, 90, 3, 45), tier(4, 130, 4, 65)],
  },
  {
    id: 'home-chef',
    title: 'Home Chef',
    goal: 'cook',
    objective: (n) => `Cook ${n} fresh meals today`,
    tiers: [tier(4, 140, 4, 70), tier(5, 190, 6, 90)],
  },
  {
    id: 'barista-hours',
    title: 'Barista Hours',
    goal: 'coffee',
    objective: (n) => `Brew ${n} coffees today`,
    tiers: [tier(3, 80, 3, 40), tier(4, 110, 4, 55)],
  },
];

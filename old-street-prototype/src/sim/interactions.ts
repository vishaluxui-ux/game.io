import { COFFEE } from './config';
import type { Stage } from './types';

export type Anim =
  | 'wave' | 'talk' | 'laugh' | 'drink' | 'hug' | 'give' | 'cook' | 'dance' | 'walkpet' | 'hands' | 'kiss' | 'slowdance' | 'cuddle';

export interface Interaction {
  id: string;
  label: string;
  stage: Stage;
  energy: number;
  cost: number;
  points: number;
  anim: Anim;
  /** Counts as time together, for becoming friends and for days together. */
  shared: boolean;
  romantic?: boolean;
  needsPet?: boolean;
  yes: string[];
  no: string[];
}

const NO = ['Not right now, thanks.', 'Maybe another time.', 'I need a moment to myself.'];
export const INTERACTIONS: Interaction[] = [
  { id: 'wave', label: 'Wave', stage: 'stranger', energy: 0, cost: 0, points: 1, anim: 'wave', shared: false, yes: ['Hey there!', 'Hi, neighbour!'], no: NO },
  { id: 'hello', label: 'Say hello', stage: 'stranger', energy: 1, cost: 0, points: 3, anim: 'talk', shared: true, yes: ['Good to meet you.', 'How is the new house?'], no: NO },
  { id: 'compliment', label: 'Compliment', stage: 'stranger', energy: 1, cost: 0, points: 4, anim: 'talk', shared: true, yes: ['That made my day.', 'You are kind.'], no: NO },
  { id: 'joke', label: 'Tell a joke', stage: 'stranger', energy: 1, cost: 0, points: 4, anim: 'laugh', shared: true, yes: ['Ha! Tell me another.', 'That was awful. I love it.'], no: NO },
  { id: 'coffee', label: 'Drink coffee', stage: 'stranger', energy: 1, cost: COFFEE, points: 6, anim: 'drink', shared: true, yes: ['Coffee? Always.', 'Just what I needed.'], no: NO },
  { id: 'hug', label: 'Hug', stage: 'friend', energy: 1, cost: 0, points: 5, anim: 'hug', shared: true, yes: ['Aw, come here.', 'I needed that.'], no: NO },
  { id: 'flower', label: 'Give a flower', stage: 'friend', energy: 1, cost: 12, points: 7, anim: 'give', shared: true, yes: ['For me? Thank you!', 'It smells lovely.'], no: NO },
  { id: 'cook', label: 'Cook together', stage: 'friend', energy: 2, cost: 15, points: 9, anim: 'cook', shared: true, yes: ['You chop, I stir.', 'This smells great.'], no: NO },
  { id: 'dance', label: 'Dance', stage: 'friend', energy: 1, cost: 0, points: 6, anim: 'dance', shared: true, yes: ['Turn it up!', 'I know this one!'], no: NO },
  { id: 'walkpet', label: 'Play with the pet', stage: 'friend', energy: 1, cost: 0, points: 6, anim: 'walkpet', shared: true, needsPet: true, yes: ['Who is a good one?', 'So soft!'], no: NO },
  { id: 'hands', label: 'Hold hands', stage: 'dating', energy: 1, cost: 0, points: 6, anim: 'hands', shared: true, romantic: true, yes: ['Your hands are warm.', 'I like this.'], no: NO },
  { id: 'kiss', label: 'Kiss', stage: 'dating', energy: 1, cost: 0, points: 8, anim: 'kiss', shared: true, romantic: true, yes: ['I was hoping you would.', 'Again?'], no: NO },
  { id: 'slowdance', label: 'Slow dance', stage: 'dating', energy: 1, cost: 0, points: 8, anim: 'slowdance', shared: true, romantic: true, yes: ['Do not step on my toes.', 'I could stay here all night.'], no: NO },
  { id: 'gift', label: 'Special gift', stage: 'dating', energy: 1, cost: 30, points: 11, anim: 'give', shared: true, romantic: true, yes: ['You remembered!', 'I will keep it forever.'], no: NO },
  { id: 'cuddle', label: 'Cuddle', stage: 'partner', energy: 1, cost: 0, points: 8, anim: 'cuddle', shared: true, romantic: true, yes: ['Five more minutes.', 'This is home.'], no: NO },
  { id: 'plan', label: 'Plan savings', stage: 'partner', energy: 1, cost: 0, points: 6, anim: 'talk', shared: true, yes: ['We are getting there.', 'I will put some in too.'], no: NO },
];
export const FAMILY_ACTIONS = [
  { id: 'talk', label: 'Catch up', energy: 1, care: 8, anim: 'talk' as Anim, minAge: 3 },
  { id: 'hug', label: 'Hug', energy: 1, care: 9, anim: 'hug' as Anim, minAge: 3 },
  { id: 'advice', label: 'Ask advice', energy: 1, care: 6, anim: 'talk' as Anim, minAge: 25 },
  { id: 'help', label: 'Help out', energy: 2, care: 14, anim: 'cook' as Anim, minAge: 40 },
  { id: 'play', label: 'Play', energy: 1, care: 10, anim: 'dance' as Anim, minAge: 3, maxAge: 17 },
  { id: 'study', label: 'Help with homework', energy: 2, care: 14, anim: 'talk' as Anim, minAge: 5, maxAge: 17 },
  { id: 'care', label: 'Feed and cuddle', energy: 1, care: 12, anim: 'cook' as Anim, minAge: 0, maxAge: 3 },
];
const ORDER: Stage[] = ['stranger', 'friend', 'dating', 'partner', 'home'];
export const reached = (have: Stage, need: Stage) => ORDER.indexOf(have) >= ORDER.indexOf(need);
export const STAGE_LABEL: Record<Stage, string> = {
  stranger: 'Neighbour', friend: 'Friend', dating: 'Dating', partner: 'Partner', home: 'Living together',
};

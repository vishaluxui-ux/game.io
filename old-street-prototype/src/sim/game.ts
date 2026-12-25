import * as C from './config';
import { ageAfter, petAgeAfter } from './ageing';
import { childTone, makePerson, randomLooks, relationLabel } from './family';
import { FAMILY_ACTIONS, INTERACTIONS, reached, type Interaction } from './interactions';
import { int, next, pick, range } from './rng';
import type { Bond, Event, GameState, Gender, Interest, Looks, Neighbour, Person, Pet, Relation, Week } from './types';

export interface NewGame {
  seed: number;
  name: string;
  gender: Gender;
  age: number;
  looks: Looks;
  country: string;
  interest: Interest;
  gentle: boolean;
  family: { name: string; relation: Relation; gender: Gender; age: number; tone: number }[];
}
export type Result = { ok: true; text: string } | { ok: false; text: string };
const yes = (text: string): Result => ({ ok: true, text });
const no = (text: string): Result => ({ ok: false, text });

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const weekday = (s: GameState) => s.day % 7;
export const isWeekend = (s: GameState) => weekday(s) >= 5;
const emptyWeek = (): Week => ({ earned: 0, bills: 0, fun: 0, saved: 0 });
const newBond = (): Bond => ({
  points: 0, days: 0, lastDay: -1, activities: 0, friend: false, stage: 'stranger', today: {}, chatOpen: false, invited: -1,
});

const CAST: [string, Gender, Interest, number, number, string, string][] = [
  ['Mira', 'woman', 'everyone', 24, 6, 'Florist', 'Talks to her plants and expects answers.'],
  ['Tomas', 'man', 'women', 27, 3, 'Carpenter', 'Built half the porches on this street.'],
  ['Zuri', 'woman', 'men', 23, 9, 'Nurse', 'Night shifts, strong coffee, loud laugh.'],
  ['Kenji', 'man', 'everyone', 29, 4, 'Chef', 'Will feed you before he asks your name.'],
  ['Elin', 'woman', 'women', 26, 2, 'Teacher', 'Knows every bird in the park.'],
  ['Omar', 'man', 'men', 31, 7, 'Musician', 'Plays the party hall on weekends.'],
  ['Priya', 'woman', 'men', 28, 5, 'Engineer', 'Fixes the street lamps for fun.'],
  ['Rowan', 'nonbinary', 'everyone', 25, 1, 'Illustrator', 'Draws people on napkins at the café.'],
];
const NEWCOMERS: [string, Gender][] = [
  ['Asel', 'woman'], ['Diego', 'man'], ['Noor', 'woman'], ['Finn', 'man'], ['Amara', 'woman'], ['Luca', 'man'], ['Sage', 'nonbinary'],
  ['Hana', 'woman'], ['Idris', 'man'], ['Vera', 'woman'], ['Mateo', 'man'], ['Wren', 'nonbinary'],
];
const JOBS = ['Baker', 'Gardener', 'Writer', 'Mechanic', 'Vet', 'Postal worker', 'Librarian', 'Tailor'];
const likes = (h: GameState) => {
  const pool = INTERACTIONS.filter((i) => i.id !== 'wave' && i.id !== 'plan').map((i) => i.id);
  return [pick(h, pool.slice(0, 4)), pick(h, pool.slice(4, 9)), pick(h, pool.slice(9))];
};

export function newGame(n: NewGame): GameState {
  const s = {
    version: 1, rng: n.seed | 0, day: 0, country: n.country, interest: n.interest, gentle: n.gentle, family: [], neighbours: [],
    bonds: {}, partnerId: null, wallet: 200, jar: 0, sharedJar: 0, energy: C.ENERGY_PER_DAY, worked: false, ate: false,
    coffeeToday: false, partied: false, career: { level: 1, xp: 0 }, pet: null, furniture: [], babyDue: -1, week: emptyWeek(), inbox: [], album: [],
    generation: 1, nextId: 1,
  } as unknown as GameState;
  s.player = makePerson(s, { name: n.name, gender: n.gender, age: Math.max(C.ADULT, n.age), looks: n.looks });
  s.family = n.family.slice(0, C.MAX_FAMILY).map((f) => makePerson(s, {
    name: f.name, gender: f.gender, age: f.age, relation: f.relation, looks: randomLooks(s, f.gender, f.tone, f.age),
  }));
  s.neighbours = CAST.map(([name, gender, interest, age, tone, job, bio]) => ({
    ...makePerson(s, { name, gender, age, looks: randomLooks(s, gender, tone, age) }), interest, job, bio, likes: likes(s),
  }));
  for (const nb of s.neighbours) s.bonds[nb.id] = newBond();
  s.album.push({ day: 0, text: `${n.name} moved to the street.` });
  s.inbox.push('Welcome to the street! Your first shift is at the office. Rent is due on Sunday.');
  return s;
}

export const neighbour = (s: GameState, id: string) => s.neighbours.find((n) => n.id === id);
export const living = (s: GameState) => s.family.filter((f) => f.alive);
/** Children who live in the player's home. */
export const kids = (s: GameState) => living(s).filter((f) => ['daughter', 'son', 'child'].includes(f.relation ?? '') && f.age < C.ADULT);

function spend(s: GameState, amount: number, kind: 'fun' | 'bills') {
  s.wallet -= amount;
  s.week[kind] += amount;
}

const wants = (i: Interest, g: Gender) => i === 'everyone' || (i === 'women' && g !== 'man') || (i === 'men' && g !== 'woman');
/** Romance needs two adults who are both interested. */
export function attracted(s: GameState, n: Neighbour): boolean {
  return s.interest !== 'friends' && s.player.age >= C.ADULT && n.age >= C.ADULT && wants(s.interest, n.gender) && wants(n.interest, s.player.gender);
}

export function available(s: GameState, id: string): Interaction[] {
  const b = s.bonds[id];
  return INTERACTIONS.filter((i) => reached(b.stage, i.stage) && (!i.needsPet || s.pet));
}

/** How likely a yes is. Repeating one action all day stops working. */
export function chance(s: GameState, id: string, i: Interaction): number {
  const b = s.bonds[id], n = neighbour(s, id)!;
  const again = b.today[i.id] ?? 0;
  const base = 0.72 + b.points / 260 + (n.likes.includes(i.id) ? 0.18 : 0) - again * 0.28;
  return i.id === 'wave' ? 1 : Math.max(0.05, Math.min(0.98, base));
}

export type Outcome = { ok: boolean; accepted: boolean; text: string; gain: number; friend?: boolean };
export function interact(s: GameState, id: string, actionId: string): Outcome {
  const i = INTERACTIONS.find((x) => x.id === actionId)!, b = s.bonds[id], n = neighbour(s, id);
  const stop = (text: string): Outcome => ({ ok: false, accepted: false, text, gain: 0 });
  if (!n || !b || !reached(b.stage, i.stage)) return stop('You do not know each other well enough yet.');
  if (i.needsPet && !s.pet) return stop('You need a pet for that.');
  if (s.energy < i.energy) return stop('You are too tired. Sleep to get your energy back.');
  if (s.wallet < i.cost) return stop('You cannot afford that today.');
  if (next(s) > chance(s, id, i)) {
    b.today[i.id] = (b.today[i.id] ?? 0) + 1; // a quiet no: it costs nothing
    return { ok: true, accepted: false, text: pick(s, i.no), gain: 0 };
  }
  const again = b.today[i.id] ?? 0;
  s.energy -= i.energy;
  if (i.cost) spend(s, i.cost, 'fun');
  const like = n.likes.includes(i.id) ? 1.4 : 1;
  let gain = i.points * like * (again === 0 ? 1 : again === 1 ? 0.4 : 0);
  b.today[i.id] = again + 1;
  if (i.shared) {
    b.activities++;
    if (b.lastDay !== s.day) { b.days++; b.lastDay = s.day; }
    if (b.invited === s.day) { gain += 4; b.invited = -1; }
  }
  gain = Math.round(gain);
  b.points = Math.min(100, b.points + gain);
  let text = pick(s, i.yes), friend = false;
  if (!b.friend && b.activities >= C.FRIEND_ACTIVITIES) {
    b.friend = true; b.stage = 'friend'; b.chatOpen = true; friend = true;
    text = 'Shall we be friends? You can message me any time.';
    s.album.push({ day: s.day, text: `Became friends with ${n.name}.` });
  }
  return { ok: true, accepted: true, text, gain, friend };
}

export interface NextStep { label: string; ready: boolean; needs: string[] }
/** The next stage of a relationship and what is still missing. */
export function nextStep(s: GameState, id: string): NextStep | null {
  const b = s.bonds[id], n = neighbour(s, id);
  if (!n) return null;
  const needs: string[] = [];
  const days = (d: number) => { if (b.days < d) needs.push(`${d - b.days} more day${d - b.days === 1 ? '' : 's'} together`); };
  const close = (p: number) => { if (b.points < p) needs.push(`closeness ${b.points} of ${p}`); };
  let label = '';
  if (b.stage === 'stranger') {
    const left = C.FRIEND_ACTIVITIES - b.activities;
    return { label: 'Become friends', ready: false, needs: [`${left} more shared activit${left === 1 ? 'y' : 'ies'}`] };
  }
  if (b.stage === 'friend') {
    if (!attracted(s, n)) return null;
    label = 'Ask to start dating'; days(C.DATING_DAYS); close(45);
    if (s.partnerId && s.partnerId !== id) needs.push('you are already seeing someone');
  } else if (b.stage === 'dating') { label = 'Ask to be partners'; days(C.PARTNER_DAYS); close(65); }
  else if (b.stage === 'partner') {
    label = 'Move in together'; days(C.HOME_DAYS); close(75);
    if (s.sharedJar < C.HOME_DEPOSIT) needs.push(`${C.HOME_DEPOSIT - s.sharedJar} more coins in your shared jar`);
  } else return null;
  return { label, ready: needs.length === 0, needs };
}

export function advance(s: GameState, id: string): Result {
  const step = nextStep(s, id), b = s.bonds[id], n = neighbour(s, id);
  if (!step || !n) return no('There is no next step here.');
  if (!step.ready) return no(`Not yet: ${step.needs.join(', ')}.`);
  if (b.stage === 'friend') {
    b.stage = 'dating'; s.partnerId = id;
    s.album.push({ day: s.day, text: `Started dating ${n.name}.` });
    return yes('I hoped you would ask. Yes!');
  }
  if (b.stage === 'dating') {
    b.stage = 'partner';
    s.album.push({ day: s.day, text: `${n.name} and ${s.player.name} became partners.` });
    return yes('Partners. I like how that sounds.');
  }
  b.stage = 'home'; s.sharedJar -= C.HOME_DEPOSIT;
  s.album.push({ day: s.day, text: `${n.name} moved in.` });
  return yes('I have already packed.');
}

/** Either person can step back at any time, and it costs nothing. */
export function stepBack(s: GameState, id: string): Result {
  const b = s.bonds[id], n = neighbour(s, id);
  if (!b || !n) return no('');
  if (s.partnerId === id) {
    s.partnerId = null;
    s.wallet += Math.ceil(s.sharedJar / 2); // your own half comes back
    s.sharedJar = 0;
    s.babyDue = -1;
    s.album.push({ day: s.day, text: `${n.name} and ${s.player.name} went separate ways.` });
  }
  b.stage = 'friend'; b.points = Math.min(b.points, 35);
  return yes('I understand. Thank you for being honest.');
}

export function familyAct(s: GameState, id: string, actionId: string): Result {
  const f = s.family.find((x) => x.id === id && x.alive), a = FAMILY_ACTIONS.find((x) => x.id === actionId);
  if (!f || !a) return no('They are not here.');
  if (s.energy < a.energy) return no('You are too tired. Sleep to get your energy back.');
  s.energy -= a.energy;
  f.care = Math.min(100, f.care + a.care);
  if (actionId === 'advice') {
    return yes(pick(s, [
      'Put a little in the jar before you spend. Every week.', 'Turn up when you say you will. That is most of love.',
      'Rent first. Then food. Then fun.', 'An empty jar makes a small problem big.',
    ]));
  }
  if (f.age < 3) return yes('Giggles.');
  return yes(pick(s, ['It is so good to see you.', 'Stay for tea?', 'You always know when to visit.', 'Thank you, really.']));
}
export const familyActions = (f: Person) => FAMILY_ACTIONS.filter((a) => f.age >= a.minAge && f.age <= (a.maxAge ?? 200));

export const shiftPay = (s: GameState) => C.PAY + (s.career.level - 1) * C.RAISE;
export function canWork(s: GameState): Result {
  if (isWeekend(s)) return no('The office is closed at the weekend.');
  if (s.worked) return no('You have already worked today.');
  if (s.energy < C.SHIFT_ENERGY) return no(`A shift needs ${C.SHIFT_ENERGY} energy.`);
  return yes('');
}
/** Finish a shift. Accuracy from 0 to 1 moves the career along; pay does not depend on it. */
export function finishShift(s: GameState, accuracy: number): Result {
  const check = canWork(s);
  if (!check.ok) return check;
  const pay = shiftPay(s);
  s.worked = true; s.energy -= C.SHIFT_ENERGY; s.wallet += pay; s.week.earned += pay;
  s.career.xp += Math.round(5 + 15 * Math.max(0, Math.min(1, accuracy)));
  if (s.career.xp >= s.career.level * 100) {
    s.career.xp -= s.career.level * 100; s.career.level++;
    s.album.push({ day: s.day, text: `Promoted to level ${s.career.level} at work.` });
    return yes(`You earned ${pay} coins and a promotion. The next shift pays ${shiftPay(s)}.`);
  }
  return yes(`You earned ${pay} coins.`);
}

export function eat(s: GameState): Result {
  if (s.ate) return no('You have already eaten today.');
  s.ate = true; s.energy = Math.min(C.ENERGY_PER_DAY + 2, s.energy + 2);
  return yes('A proper breakfast. You feel ready for the day.');
}
export function buyCoffee(s: GameState): Result {
  if (s.coffeeToday) return no('One coffee a day is plenty.');
  if (s.wallet < C.COFFEE) return no('You cannot afford a coffee today.');
  s.coffeeToday = true; spend(s, C.COFFEE, 'fun'); s.energy = Math.min(C.ENERGY_PER_DAY + 2, s.energy + 1);
  return yes('Hot, strong, and 10 coins.');
}

export function joinParty(s: GameState): Result {
  if (!isWeekend(s)) return no('Parties are on Saturday and Sunday.');
  if (s.partied) return no('You are already on the list tonight.');
  if (s.wallet < C.PARTY) return no(`A ticket costs ${C.PARTY} coins.`);
  s.partied = true; spend(s, C.PARTY, 'fun');
  // Everyone you know is glad you came.
  for (const n of s.neighbours) if (s.bonds[n.id].friend) s.bonds[n.id].points = Math.min(100, s.bonds[n.id].points + 2);
  return yes('You are in. Find someone to dance with.');
}

export function save(s: GameState, amount: number, shared = false): Result {
  const a = Math.floor(amount);
  if (a > 0 && s.wallet < a) return no('You do not have that much in your wallet.');
  const key = shared ? 'sharedJar' : 'jar';
  if (shared && a < 0) return no('The shared jar is for your new home.');
  if (a < 0 && s[key] < -a) return no('There is not that much in the jar.');
  if (a === 0) return no('');
  s.wallet -= a; s[key] += a; s.week.saved += a;
  return yes(a > 0 ? `${a} coins put away.` : `${-a} coins taken out.`);
}

export const FURNITURE = [
  { id: 'rug', label: 'Woven rug', cost: 40 }, { id: 'lamp', label: 'Reading lamp', cost: 35 },
  { id: 'plant', label: 'Potted fig', cost: 30 }, { id: 'shelf', label: 'Bookshelf', cost: 80 },
  { id: 'art', label: 'Big painting', cost: 60 }, { id: 'piano', label: 'Upright piano', cost: 240 },
];
export function buyFurniture(s: GameState, id: string): Result {
  const f = FURNITURE.find((x) => x.id === id)!;
  if (s.furniture.includes(id)) return no('You already have one.');
  if (s.wallet < f.cost) return no(`You need ${f.cost - s.wallet} more coins.`);
  s.furniture.push(id); spend(s, f.cost, 'fun');
  return yes(`${f.label} is waiting at home.`);
}
export function adoptPet(s: GameState, kind: Pet['kind'], name: string, coat: number): Result {
  if (s.pet) return no('You already have a pet.');
  if (s.wallet < C.ADOPT_PET) return no(`Adoption costs ${C.ADOPT_PET} coins.`);
  spend(s, C.ADOPT_PET, 'fun');
  s.pet = { kind, name, coat, age: 0.3, deathAge: range(s, C.PET_DEATH_MIN, C.PET_DEATH_MAX), love: 40, fedDay: s.day, playedDay: -1 };
  s.album.push({ day: s.day, text: `${name} the ${kind} came home.` });
  return yes(`${name} is yours.`);
}
export function petCare(s: GameState, what: 'feed' | 'play'): Result {
  const p = s.pet;
  if (!p) return no('');
  if (what === 'feed') {
    if (p.fedDay === s.day) return no(`${p.name} is full.`);
    p.fedDay = s.day; p.love = Math.min(100, p.love + 4);
    return yes(`${p.name} eats every bite.`);
  }
  if (p.playedDay === s.day) return no(`${p.name} is worn out for today.`);
  if (s.energy < 1) return no('You are too tired to play.');
  s.energy--; p.playedDay = s.day; p.love = Math.min(100, p.love + 7);
  return yes(`${p.name} wants to go again.`);
}

/** A shared home, or a single adult, can welcome a child. It takes a week to prepare. */
export function planBaby(s: GameState): Result {
  if (s.babyDue >= 0) return no('You are already getting ready.');
  if (kids(s).length >= 3) return no('The house is full.');
  if (s.partnerId && s.bonds[s.partnerId].stage !== 'home') return no('Move in together first.');
  s.babyDue = s.day + C.BABY_WAIT;
  return yes('A week to get everything ready.');
}
export function welcomeBaby(s: GameState, name: string, gender: Gender): Person {
  const partner = s.partnerId ? neighbour(s, s.partnerId) : undefined;
  const tone = partner ? childTone(s, s.player.looks.tone, partner.looks.tone) : s.player.looks.tone;
  const looks = randomLooks(s, gender, tone, 0);
  looks.hairColor = pick(s, [s.player.looks.hairColor, partner?.looks.hairColor ?? s.player.looks.hairColor]);
  const relation: Relation = gender === 'woman' ? 'daughter' : gender === 'man' ? 'son' : 'child';
  const baby = makePerson(s, { name, gender, age: 0, relation, looks });
  s.family.push(baby); s.babyDue = -1;
  s.album.push({ day: s.day, text: `${name} joined the family.` });
  return baby;
}

/** Sleep: settle the day, move the calendar on, and let everyone grow a little older. */
export function sleep(s: GameState, auto = false): Event[] {
  const out: Event[] = [];
  if (auto && !isWeekend(s)) { const p = shiftPay(s); s.wallet += p; s.week.earned += p; }
  spend(s, C.FOOD_PER_DAY, 'bills');

  // Now and then something breaks. An emergency jar takes the sting out.
  if (!auto && s.day > 5 && next(s) < 0.05) {
    const [thing, cost] = pick(s, [['The boiler', 80], ['A window', 45], ['The front step', 60], ['The fridge', 70]] as const);
    if (s.jar >= cost) { s.jar -= cost; s.week.bills += cost; out.push({ kind: 'note', text: `${thing} broke. Your savings covered the ${cost} coins.` }); }
    else { spend(s, cost, 'bills'); out.push({ kind: 'note', text: `${thing} broke and cost ${cost} coins. A little in the savings jar would help next time.` }); }
  }

  if (weekday(s) === 6) {
    const together = s.partnerId && s.bonds[s.partnerId].stage === 'home';
    spend(s, together ? C.RENT / 2 : C.RENT, 'bills');
    if (s.pet) spend(s, C.PET_PER_WEEK, 'bills');
    const young = kids(s).length;
    if (young) spend(s, young * (together ? C.BABY_PER_WEEK / 2 : C.BABY_PER_WEEK), 'bills');
    if (s.partnerId && s.bonds[s.partnerId].stage === 'partner') s.sharedJar += C.PARTNER_SAVES;
    if (s.wallet < 0 && s.jar > 0) { const t = Math.min(s.jar, -s.wallet); s.jar -= t; s.wallet += t; s.week.saved -= t; }
    out.push({ kind: 'week', week: s.week, wallet: s.wallet, jar: s.jar });
    s.week = emptyWeek();
  }

  s.day++;
  s.energy = C.ENERGY_PER_DAY; s.worked = s.ate = s.coffeeToday = s.partied = false; s.inbox = [];
  growOlder(s, out);

  for (const n of s.neighbours) {
    const b = s.bonds[n.id];
    b.today = {};
    if (b.invited >= 0 && b.invited < s.day) {
      b.points = Math.max(0, b.points - 3); b.invited = -1;
      if (!auto) s.inbox.push(`${n.name}: I waited for you yesterday. Is everything all right?`);
    }
    if (!auto && b.lastDay >= 0 && s.day - b.lastDay > 3) b.points = Math.max(0, b.points - 0.5);
    if (!auto && b.friend && b.invited < 0 && next(s) < 0.12) {
      b.invited = s.day; s.inbox.push(`${n.name}: Shall we do something today? I would love the company.`);
    }
  }
  if (!auto) {
    const adults = living(s).filter((f) => f.age >= 30);
    if (adults.length && next(s) < 0.3) {
      const f = pick(s, adults);
      s.inbox.push(`${f.name}: ${pick(s, ['Come by when you have a minute.', 'Could you help me with the garden?', 'I made too much soup.', 'Are you eating properly?'])}`);
    }
    if (weekday(s) >= 5) s.inbox.push('There is a party at the hall tonight. Everyone will be there.');
  }
  if (s.babyDue >= 0 && s.day >= s.babyDue) out.push({ kind: 'baby' });
  return out;
}

function growOlder(s: GameState, out: Event[]) {
  const step = (p: Person) => {
    const before = Math.floor(p.age);
    p.age = ageAfter(p.age, 1);
    return Math.floor(p.age) > before;
  };
  for (const f of living(s)) {
    if (step(f) && [1, 4, 13, 18].includes(Math.floor(f.age))) out.push({ kind: 'note', text: `${f.name} turned ${Math.floor(f.age)}.` });
    f.care = Math.max(0, f.care - 0.6);
    if (f.age >= f.deathAge) {
      f.alive = false;
      const who = relationLabel(f.relation).toLowerCase();
      if (s.gentle) f.retired = true;
      const text = s.gentle
        ? `Your ${who} ${f.name} has moved to the countryside, happy and at peace.`
        : `Your ${who} ${f.name} died peacefully at ${Math.floor(f.age)}. The family gathered to say goodbye.`;
      s.album.push({ day: s.day, text }); out.push({ kind: 'farewell', text, who: f.name });
    }
  }
  s.neighbours = s.neighbours.map((n) => {
    step(n);
    if (n.age < n.deathAge) return n;
    const b = s.bonds[n.id];
    if (b.friend) {
      const text = s.gentle ? `${n.name} has retired to the countryside.` : `${n.name} died peacefully at ${Math.floor(n.age)}.`;
      s.album.push({ day: s.day, text }); out.push({ kind: 'farewell', text, who: n.name });
    }
    delete s.bonds[n.id];
    if (s.partnerId === n.id) { s.partnerId = null; s.wallet += s.sharedJar; s.sharedJar = 0; }
    const fresh = newcomer(s);
    out.push({ kind: 'note', text: `${fresh.name} moved to the street.` });
    return fresh;
  });
  if (s.pet) {
    s.pet.age = petAgeAfter(s.pet.age, 1);
    if (s.pet.age >= s.pet.deathAge) {
      const p = s.pet;
      const text = s.gentle ? `${p.name} has gone to live on a farm in the countryside.` : `${p.name} died of old age, asleep in the sun.`;
      s.album.push({ day: s.day, text }); out.push({ kind: 'farewell', text, who: p.name }); s.pet = null;
    }
  }
  if (step(s.player)) out.push({ kind: 'note', text: `Happy birthday! You are ${Math.floor(s.player.age)}.` });
  if (s.player.age >= s.player.deathAge) {
    const text = s.gentle
      ? `${s.player.name} retired to the countryside at ${Math.floor(s.player.age)}, after a full life.`
      : `${s.player.name} died peacefully at ${Math.floor(s.player.age)}, after a full life.`;
    s.album.push({ day: s.day, text }); out.push({ kind: 'player-end', text });
  }
}

function newcomer(s: GameState): Neighbour {
  const taken = new Set(s.neighbours.map((n) => n.name));
  const [name, gender] = pick(s, NEWCOMERS.filter(([n]) => !taken.has(n)));
  const n: Neighbour = {
    ...makePerson(s, { name, gender, age: int(s, 21, 34) }), interest: pick(s, ['men', 'women', 'everyone'] as const),
    job: pick(s, JOBS), bio: 'New on the street and still unpacking.', likes: likes(s),
  };
  s.bonds[n.id] = newBond();
  return n;
}

/** Who can carry the story on: grown children first, then other adult relatives. */
export function heirs(s: GameState): Person[] {
  const own = (f: Person) => (['daughter', 'son', 'child'].includes(f.relation ?? '') ? 0 : 1);
  return living(s).filter((f) => f.age >= C.ADULT && f.age < C.OLD_AGE).sort((a, b) => own(a) - own(b) || a.age - b.age);
}

/** Continue as an heir. Home, savings and pet pass on; the street has to get to know them. */
export function continueAs(s: GameState, heirId: string | null): void {
  const old = s.player;
  const heir = heirs(s).find((h) => h.id === heirId)
    ?? makePerson(s, { name: pick(s, NEWCOMERS)[0], gender: 'nonbinary', age: C.START_AGE + 2, looks: randomLooks(s, 'nonbinary', old.looks.tone) });
  const isChild = ['daughter', 'son', 'child'].includes(heir.relation ?? '');
  const partner = s.partnerId ? neighbour(s, s.partnerId) : undefined;
  s.family = s.family.filter((f) => f.id !== heir.id).map((f) => {
    const sibling = isChild && ['daughter', 'son', 'child'].includes(f.relation ?? '');
    const relation: Relation = sibling ? (f.gender === 'woman' ? 'sister' : f.gender === 'man' ? 'brother' : 'sibling') : 'relative';
    return { ...f, relation };
  });
  if (partner && s.bonds[partner.id].stage === 'home') {
    s.neighbours = s.neighbours.filter((n) => n.id !== partner.id);
    delete s.bonds[partner.id];
    const { interest: _i, likes: _l, job: _j, bio: _b, ...person } = partner;
    s.family.push({ ...person, relation: isChild ? (partner.gender === 'woman' ? 'mother' : partner.gender === 'man' ? 'father' : 'parent') : 'relative' });
    s.neighbours.push(newcomer(s));
  }
  heir.relation = undefined;
  s.player = heir;
  s.partnerId = null; s.wallet += s.sharedJar; s.sharedJar = 0; s.babyDue = -1;
  s.career = { level: 1, xp: 0 }; s.generation++;
  for (const n of s.neighbours) s.bonds[n.id] = { ...newBond(), points: 8 };
  s.album.push({ day: s.day, text: `${heir.name} took over the family home from ${old.name}.` });
}

/** Testing shortcut: let many days pass, stopping when something needs the player. */
export function skip(s: GameState, days: number): Event[] {
  const out: Event[] = [];
  for (let d = 0; d < days; d++) {
    const events = sleep(s, true).filter((e) => e.kind !== 'week');
    out.push(...events);
    if (events.some((e) => e.kind === 'baby' || e.kind === 'player-end')) break;
  }
  return out;
}

export function load(text: string): GameState | null {
  try {
    const s = JSON.parse(text) as GameState;
    return s?.version === 1 && s.player && Array.isArray(s.neighbours) && s.bonds ? s : null;
  } catch { return null; }
}

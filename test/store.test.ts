import { beforeEach, expect, test, vi } from 'vitest';

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
  removeItem: (key: string) => void saved.delete(key),
});

const { useGameStore, createNewGame, restoreSave, advance, flushSave, SAVE_KEY } = await import('../src/store/gameStore');
const { decayPerMinute, freshMealBonus, neighborVisitGems, shiftPay, workSpeed, moodOf } = await import('../src/game/rules');
const { cleanCharacter, randomCharacter } = await import('../src/data/characterOptions');
const { getDailyChallenge, utcDateKey } = await import('../src/utils/dailySeed');

type Character = ReturnType<typeof randomCharacter>;
const game = () => useGameStore.getState();
const NOON = 12 * 60;
const NIGHT = 23 * 60;

/** The first date from launch whose challenge has this goal. */
function dateWithGoal(goal: string, moodFloor: boolean): Date {
  for (let i = 0; i < 400; i++) {
    const date = new Date(Date.UTC(2026, 11, 25 + i, 12));
    const challenge = getDailyChallenge(utcDateKey(date));
    if (challenge.goal === goal && (challenge.moodFloor !== undefined) === moodFloor) return date;
  }
  throw new Error(`No date with goal ${goal}`);
}

function finishQueue(now = new Date()) {
  for (let i = 0; i < 20_000 && game().queue.length > 0; i++) {
    game().startNextTask();
    game().tick(0.1, now);
  }
  expect(game().queue).toHaveLength(0);
}

beforeEach(() => {
  game().resetGame();
  game().saveCharacter({ traits: ['foodie', 'early-bird'] });
});

test('each trait changes its formula', () => {
  const who = (first: Character['traits'][0], second: Character['traits'][1]) => cleanCharacter({ traits: [first, second] });
  const plain = who('foodie', 'early-bird');
  const at = (character: Character, clockMinutes = NOON, furnitureCount = 12) => ({ character, clockMinutes, furnitureCount });

  const owl = who('night-owl', 'workaholic');
  expect(workSpeed(owl, NIGHT)).toBeCloseTo(workSpeed(owl, NOON) * 1.2);
  expect(decayPerMinute('energy', at(owl, NIGHT))).toBeLessThan(decayPerMinute('energy', at(owl, NOON)));
  expect(shiftPay(owl, 1)).toBe(shiftPay(plain, 1) * 1.25);
  expect(decayPerMinute('fun', at(owl))).toBeGreaterThan(decayPerMinute('fun', at(plain)));

  const calm = who('minimalist', 'social-butterfly');
  expect(decayPerMinute('comfort', at(calm, NOON, 12))).toBeLessThan(decayPerMinute('comfort', at(calm, NOON, 24)));
  expect(decayPerMinute('comfort', at(calm, NOON, 40))).toBeCloseTo(decayPerMinute('comfort', at(plain)));
  expect(decayPerMinute('social', at(calm))).toBeLessThan(decayPerMinute('social', at(plain)));
  expect(neighborVisitGems(calm)).toBeGreaterThan(neighborVisitGems(plain));
  expect(freshMealBonus(plain)).toBe(1.3);
});

test('Early Bird recovers 25% more Energy from sleep', () => {
  const gained = (traits: Character['traits']) => {
    game().resetGame();
    game().saveCharacter({ traits });
    useGameStore.setState({ needs: { ...game().needs, energy: 0 } });
    game().queueAction('sleep');
    finishQueue();
    return game().needs.energy;
  };
  expect(gained(['foodie', 'early-bird']) - gained(['foodie', 'minimalist'])).toBeCloseTo(75 * 0.25, 0);
});

test('cook then eat fills Hunger, and eating needs a meal', () => {
  expect(game().queueAction('eat').ok).toBe(false);
  useGameStore.setState({ needs: { ...game().needs, hunger: 20 } });
  expect(game().queueAction('cook').ok).toBe(true);
  expect(game().queueAction('eat').ok).toBe(true);
  finishQueue();
  expect(game().needs.hunger).toBeGreaterThan(75);
  expect(game().freshMeals).toBe(0);
  expect(game().buffs[0]?.amount).toBeCloseTo(7.8);
});

test('cancelling the cooking drops the meal that depended on it', () => {
  game().queueAction('cook');
  game().queueAction('eat');
  game().cancelTask(game().queue[0]!.id);
  finishQueue();
  expect(game().needs.hunger).toBeLessThan(createNewGame().needs.hunger);
});

test('work pays, and the clock and needs follow the speed', () => {
  game().queueAction('work');
  const before = game().cash;
  finishQueue(dateWithGoal('cook', true));
  expect(game().cash).toBe(before + 120);

  const slow = game().clockMinutes;
  game().setSpeed(3);
  game().tick(10);
  expect(game().clockMinutes).toBeCloseTo(slow + 30);
});

test('a finished challenge pays once and builds the streak', () => {
  const now = dateWithGoal('cook', false);
  const { target, reward } = getDailyChallenge(utcDateKey(now));
  const gems = game().gems;
  for (let i = 0; i < target + 1; i++) {
    game().queueAction('cook');
    finishQueue(now);
  }
  expect(game().daily).toMatchObject({ completed: true, progress: target });
  expect(game().gems).toBe(gems + reward.gems);
  expect(game().streak.count).toBe(1);

  const tomorrow = new Date(now.getTime() + 86_400_000);
  game().tick(0.1, tomorrow);
  expect(game().daily).toMatchObject({ completed: false, progress: 0 });
});

test('a challenge with a Mood floor ignores progress made in a bad mood', () => {
  const now = dateWithGoal('cook', true);
  const low = { energy: 30, hunger: 30, hygiene: 30, fun: 30, social: 30, comfort: 30 };
  expect(moodOf(low, [])).toBe(30);
  useGameStore.setState({ needs: low });
  game().queueAction('cook');
  finishQueue(now);
  expect(game().daily.progress).toBe(0);
  useGameStore.setState({ needs: createNewGame().needs });
  game().queueAction('cook');
  finishQueue(now);
  expect(game().daily.progress).toBe(1);
});

test('buying, moving, storing and placing furniture', () => {
  const cash = game().cash;
  expect(game().buyItem('bed', 5, 8).ok).toBe(false);
  expect(game().buyItem('plant', 6, 8).ok).toBe(true);
  expect(game().cash).toBe(cash - 45);
  const plant = game().room.items.at(-1)!;
  expect(game().moveItem(plant.uid, 0, 0).ok).toBe(false);
  expect(game().moveItem(plant.uid, 6, 9).ok).toBe(true);
  expect(game().storeItem('s-desk')).toEqual({ ok: false, reason: 'Clear the top of it first' });
  expect(game().storeItem(plant.uid).ok).toBe(true);
  expect(game().inventory).toEqual({ plant: 1 });
  expect(game().placeStoredItem('plant', 6, 8).ok).toBe(true);
  expect(game().inventory).toEqual({});
});

test('a save comes back the same after a reload', async () => {
  game().saveCharacter({ name: 'Meera', topColor: '#0E9F9A' });
  game().buyItem('plant', 6, 8);
  game().queueAction('cook');
  flushSave();
  const text = saved.get(SAVE_KEY)!;
  const before = JSON.stringify(restoreSave(game()));

  game().resetGame();
  flushSave();
  saved.set(SAVE_KEY, text);
  await useGameStore.persist.rehydrate();
  expect(JSON.stringify(restoreSave(game()))).toBe(before);
  expect(game().character.name).toBe('Meera');
  expect(game().characterCreated).toBe(true);
});

test('a version 1 save keeps the character and cash but gets the new room', async () => {
  const old = { ...createNewGame(), cash: 1234, characterCreated: true, room: { size: 10, items: [] } };
  flushSave();
  saved.set(SAVE_KEY, JSON.stringify({ state: old, version: 1 }));
  await useGameStore.persist.rehydrate();
  expect(game().cash).toBe(1234);
  expect(game().room.items).toHaveLength(createNewGame().room.items.length);
});

test('damaged saves still open', () => {
  for (const bad of [null, 'x', [], { room: { items: [null, { catalogId: 'nope' }] }, queue: [null, {}], buffs: 'x', needs: null, daily: 3, cash: NaN }]) {
    const state = restoreSave(bad);
    expect(() => advance(state, 1, new Date())).not.toThrow();
    expect(state.cash).toBe(500);
    expect(state.characterCreated).toBe(false);
  }
});

test('character input is cleaned, and random characters are always valid', () => {
  expect(cleanCharacter({ name: `  ${'a'.repeat(40)}`, age: 99, traits: ['foodie', 'foodie'] })).toMatchObject({
    name: 'a'.repeat(20),
    age: 65,
    traits: ['night-owl', 'workaholic'],
  });
  for (let i = 0; i < 300; i++) {
    const character = randomCharacter();
    expect(cleanCharacter(character)).toEqual(character);
  }
});

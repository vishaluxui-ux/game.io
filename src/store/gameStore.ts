import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ACTIONS } from '../data/actions';
import { DEFAULT_CHARACTER, cleanCharacter } from '../data/characterOptions';
import { getFurniture, isFurnitureId } from '../data/furniture';
import { createStarterRoom } from '../data/starterRoom';
import { canPlace, itemsOnTop } from '../game/grid';
import {
  CLOCK_MINUTES_PER_SECOND,
  MINUTES_PER_DAY,
  clampNeed,
  currentStreak,
  decayPerMinute,
  freshMealBonus,
  levelFromXp,
  moodOf,
  neighborVisitGems,
  shiftPay,
  sleepRecovery,
  workSpeed,
} from '../game/rules';
import type {
  ActionId,
  ChallengeGoal,
  Character,
  DailyProgress,
  GameSpeed,
  MoodBuff,
  Needs,
  PlacedItem,
  QueuedTask,
  RoomLayout,
  Rotation,
  Streak,
} from '../game/types';
import { NEED_IDS } from '../game/types';
import { getDailyChallenge, utcDateKey } from '../utils/dailySeed';
import { createThrottledStorage } from './storage';

export const SAVE_KEY = 'blockzero-save';
export const QUEUE_LIMIT = 6;

const FRESH_MEAL_BUFF = { label: 'Fresh home cooking', amount: 6, seconds: 180 };
const NEIGHBOR_SOCIAL = 20;

/** Everything here is written to localStorage. */
export interface GameData {
  character: Character;
  /** False until the player presses "Start Life", which is what opens the creator on a new game. */
  characterCreated: boolean;
  needs: Needs;
  buffs: MoodBuff[];
  cash: number;
  gems: number;
  xp: number;
  streak: Streak;
  daily: DailyProgress;
  /** Cooked meals waiting to be eaten. */
  freshMeals: number;
  /** Furniture owned but not in the room: catalog id to quantity. */
  inventory: Record<string, number>;
  room: RoomLayout;
  queue: QueuedTask[];
  /** Used to make task and furniture ids. */
  nextId: number;
  /** In-game time, in minutes since midnight. */
  clockMinutes: number;
  speed: GameSpeed;
}

export type Result = { ok: true } | { ok: false; reason: string };

export interface GameActions {
  /** Advances the game by real seconds. The game loop calls this. */
  tick: (seconds: number, now?: Date) => void;
  saveCharacter: (input: Partial<Character>) => void;
  setSpeed: (speed: GameSpeed) => void;

  queueAction: (action: ActionId, itemUid?: string) => Result;
  /** Called when the character reaches the furniture for the first task in the queue. */
  startNextTask: () => void;
  cancelTask: (id: number) => void;

  buyItem: (catalogId: string, x: number, y: number, rotation?: Rotation) => Result;
  moveItem: (uid: string, x: number, y: number, rotation?: Rotation) => Result;
  storeItem: (uid: string) => Result;
  placeStoredItem: (catalogId: string, x: number, y: number, rotation?: Rotation) => Result;

  welcomeNeighbor: (now?: Date) => void;
  resetGame: () => void;
}

export type GameState = GameData & GameActions;

const OK: Result = { ok: true };
const no = (reason: string): Result => ({ ok: false, reason });

export function createNewGame(now: Date = new Date()): GameData {
  return {
    character: { ...DEFAULT_CHARACTER },
    characterCreated: false,
    needs: { energy: 88, hunger: 78, hygiene: 86, fun: 80, social: 76, comfort: 84 },
    buffs: [],
    cash: 500,
    gems: 10,
    xp: 0,
    streak: { count: 0, lastCompleted: null },
    daily: { dateKey: utcDateKey(now), progress: 0, completed: false },
    freshMeals: 0,
    inventory: {},
    room: createStarterRoom(),
    queue: [],
    nextId: 1,
    clockMinutes: 8 * 60,
    speed: 1,
  };
}

const freshDaily = (state: GameData, now: Date): DailyProgress => {
  const dateKey = utcDateKey(now);
  return state.daily.dateKey === dateKey ? state.daily : { dateKey, progress: 0, completed: false };
};

/** Adds to today's challenge if it counts this goal, and pays the reward once when it is finished. */
function countTowardChallenge(state: GameData, goal: ChallengeGoal, amount: number, now: Date): GameData {
  const daily = freshDaily(state, now);
  const challenge = getDailyChallenge(daily.dateKey);
  if (daily.completed || challenge.goal !== goal) return { ...state, daily };
  if (challenge.moodFloor !== undefined && moodOf(state.needs, state.buffs) < challenge.moodFloor) {
    return { ...state, daily };
  }

  const progress = Math.min(challenge.target, daily.progress + amount);
  if (progress < challenge.target) return { ...state, daily: { ...daily, progress } };
  return {
    ...state,
    daily: { ...daily, progress, completed: true },
    streak: { count: currentStreak(state.streak, daily.dateKey) + 1, lastCompleted: daily.dateKey },
    cash: state.cash + challenge.reward.cash,
    gems: state.gems + challenge.reward.gems,
    xp: state.xp + challenge.reward.xp,
  };
}

/** What happens once, at the end of a task. Need changes were already applied while it ran. */
function finishTask(state: GameData, action: ActionId, now: Date): GameData {
  let next: GameData = { ...state, xp: state.xp + ACTIONS[action].xp };
  if (action === 'cook') {
    const buff: MoodBuff = {
      label: FRESH_MEAL_BUFF.label,
      amount: FRESH_MEAL_BUFF.amount * freshMealBonus(state.character),
      secondsLeft: FRESH_MEAL_BUFF.seconds,
    };
    next.freshMeals += 1;
    next.buffs = [...state.buffs.filter((other) => other.label !== buff.label), buff];
  }
  if (action === 'eat') next.freshMeals = Math.max(0, state.freshMeals - 1);
  if (action === 'work') {
    const pay = shiftPay(state.character, levelFromXp(state.xp).level);
    next.cash += pay;
    next = countTowardChallenge(next, 'earn', pay, now);
  }
  return countTowardChallenge(next, action, 1, now);
}

function needGainMultiplier(character: Character, action: ActionId, need: string): number {
  if (action === 'sleep' && need === 'energy') return sleepRecovery(character);
  if (action === 'eat' && need === 'hunger') return freshMealBonus(character);
  return 1;
}

/** One step of the game, with no side effects. `seconds` already includes the 1x/2x/3x speed. */
export function advance(state: GameData, seconds: number, now: Date): GameData {
  const { character, clockMinutes } = state;
  const task = state.queue[0]?.status === 'active' ? state.queue[0] : undefined;
  const needs = { ...state.needs };

  const context = { character, clockMinutes, furnitureCount: state.room.items.length };
  for (const need of NEED_IDS) needs[need] -= (decayPerMinute(need, context) * seconds) / 60;

  let elapsed = 0;
  if (task) {
    const rate = task.action === 'work' ? workSpeed(character, clockMinutes) : 1;
    elapsed = Math.min(task.duration, task.elapsed + seconds * rate);
    const share = (elapsed - task.elapsed) / task.duration;
    for (const need of NEED_IDS) {
      const change = ACTIONS[task.action].needs[need] ?? 0;
      needs[need] += change * share * needGainMultiplier(character, task.action, need);
    }
  }
  for (const need of NEED_IDS) needs[need] = clampNeed(needs[need]);

  const next: GameData = {
    ...state,
    needs,
    buffs: state.buffs
      .map((buff) => ({ ...buff, secondsLeft: buff.secondsLeft - seconds }))
      .filter((buff) => buff.secondsLeft > 0),
    clockMinutes: (clockMinutes + seconds * CLOCK_MINUTES_PER_SECOND) % MINUTES_PER_DAY,
    daily: freshDaily(state, now),
  };
  if (!task) return next;
  if (elapsed < task.duration) return { ...next, queue: [{ ...task, elapsed }, ...state.queue.slice(1)] };
  return finishTask({ ...next, queue: state.queue.slice(1) }, task.action, now);
}

const count = (queue: readonly QueuedTask[], action: ActionId) => queue.filter((task) => task.action === action).length;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const numberOr = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

/** Rebuilds a save field by field, so an old or damaged save can never stop the game from opening. */
export function restoreSave(saved: unknown, now: Date = new Date()): GameData {
  const fresh = createNewGame(now);
  if (!isRecord(saved)) return fresh;
  const save = saved as Partial<GameData>;

  const needs = { ...fresh.needs };
  for (const id of NEED_IDS) needs[id] = clampNeed(numberOr(save.needs?.[id], fresh.needs[id]));

  const room = fresh.room;
  if (Array.isArray(save.room?.items)) {
    // Solid items go in before the things that stand on them.
    const wanted = save.room.items.filter(
      (item) => isRecord(item) && typeof item.uid === 'string' && isFurnitureId(item.catalogId) && [0, 1, 2, 3].includes(item.rotation),
    );
    const isTop = (item: PlacedItem) => getFurniture(item.catalogId).layer === 'top';
    room.items = [];
    for (const item of [...wanted.filter((i) => !isTop(i)), ...wanted.filter(isTop)]) {
      if (canPlace(room, item) && !room.items.some((other) => other.uid === item.uid)) room.items.push(item);
    }
  }

  const inventory: Record<string, number> = {};
  for (const [id, quantity] of Object.entries(isRecord(save.inventory) ? save.inventory : {})) {
    if (isFurnitureId(id) && numberOr(quantity, 0) >= 1) inventory[id] = Math.floor(quantity as number);
  }

  const daily = isRecord(save.daily) && typeof save.daily.dateKey === 'string' ? save.daily : fresh.daily;
  const lastCompleted = save.streak?.lastCompleted;
  const queue = Array.isArray(save.queue) ? save.queue : [];

  return {
    character: cleanCharacter(isRecord(save.character) ? save.character : {}),
    characterCreated: save.characterCreated === true,
    needs,
    buffs: (Array.isArray(save.buffs) ? save.buffs : []).filter(
      (buff) => isRecord(buff) && Number.isFinite(buff.amount) && Number.isFinite(buff.secondsLeft),
    ),
    cash: numberOr(save.cash, fresh.cash),
    gems: numberOr(save.gems, fresh.gems),
    xp: numberOr(save.xp, fresh.xp),
    streak: {
      count: Math.floor(numberOr(save.streak?.count, 0)),
      lastCompleted: typeof lastCompleted === 'string' && /^\d{8}$/.test(lastCompleted) ? lastCompleted : null,
    },
    daily: freshDaily(
      {
        ...fresh,
        daily: {
          dateKey: daily.dateKey,
          progress: numberOr(daily.progress, 0),
          completed: daily.completed === true,
        },
      },
      now,
    ),
    freshMeals: Math.floor(numberOr(save.freshMeals, 0)),
    inventory,
    room,
    // The character starts at the spawn tile again, so an interrupted task waits for them to walk back.
    queue: queue
      .filter(
        (task) =>
          isRecord(task) &&
          Object.hasOwn(ACTIONS, task.action) &&
          room.items.some((item) => item.uid === task.itemUid) &&
          Number.isFinite(task.id),
      )
      .slice(0, QUEUE_LIMIT)
      .map((task) => {
        const { duration } = ACTIONS[task.action];
        return { ...task, status: 'waiting' as const, duration, elapsed: Math.min(duration, numberOr(task.elapsed, 0)) };
      }),
    nextId: Math.max(
      Math.floor(numberOr(save.nextId, 1)),
      ...queue.map((task) => Math.floor(numberOr(task?.id, 0)) + 1),
    ),
    clockMinutes: numberOr(save.clockMinutes, fresh.clockMinutes) % MINUTES_PER_DAY,
    speed: save.speed === 2 || save.speed === 3 ? save.speed : 1,
  };
}

const storage = createThrottledStorage();
/** Writes any waiting changes to localStorage now. */
export const flushSave = storage.flush;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...createNewGame(),

      tick: (seconds, now = new Date()) => {
        // Life starts once the character has been created.
        if (get().characterCreated) set((state) => advance(state, seconds * state.speed, now));
      },

      saveCharacter: (input) =>
        set((state) => ({
          character: cleanCharacter({ ...state.character, ...input }),
          characterCreated: true,
        })),

      setSpeed: (speed) => set({ speed }),

      queueAction: (action, itemUid) => {
        const { queue, room, freshMeals, nextId } = get();
        const item = room.items.find(
          (entry) => (!itemUid || entry.uid === itemUid) && getFurniture(entry.catalogId).actions.includes(action),
        );
        if (!item) return no('Nothing in the room can do that');
        if (queue.length >= QUEUE_LIMIT) return no('The action queue is full');
        if (action === 'eat' && freshMeals + count(queue, 'cook') <= count(queue, 'eat')) {
          return no('Cook a meal first');
        }
        const task: QueuedTask = {
          id: nextId,
          action,
          itemUid: item.uid,
          status: 'waiting',
          elapsed: 0,
          duration: ACTIONS[action].duration,
        };
        set({ queue: [...queue, task], nextId: nextId + 1 });
        return OK;
      },

      startNextTask: () =>
        set((state) => {
          const [first, ...rest] = state.queue;
          if (!first || first.status === 'active') return state;
          // The meal this task was waiting for was cancelled.
          if (first.action === 'eat' && state.freshMeals === 0) return { queue: rest };
          return { queue: [{ ...first, status: 'active' }, ...rest] };
        }),

      cancelTask: (id) => set((state) => ({ queue: state.queue.filter((task) => task.id !== id) })),

      buyItem: (catalogId, x, y, rotation = 0) => {
        const { cash, room, nextId } = get();
        const { price } = getFurniture(catalogId);
        if (cash < price) return no('Not enough cash');
        if (!canPlace(room, { catalogId, x, y, rotation })) return no('It does not fit there');
        const item: PlacedItem = { uid: `i-${nextId}`, catalogId, x, y, rotation };
        set({ cash: cash - price, nextId: nextId + 1, room: { ...room, items: [...room.items, item] } });
        return OK;
      },

      moveItem: (uid, x, y, rotation) => {
        const { room } = get();
        const item = room.items.find((entry) => entry.uid === uid);
        if (!item) return no('That item is not in the room');
        if (itemsOnTop(room, item).length > 0) return no('Clear the top of it first');
        const moved: PlacedItem = { ...item, x, y, rotation: rotation ?? item.rotation };
        if (!canPlace(room, moved, uid)) return no('It does not fit there');
        set({ room: { ...room, items: room.items.map((entry) => (entry.uid === uid ? moved : entry)) } });
        return OK;
      },

      storeItem: (uid) => {
        const { room, inventory, queue } = get();
        const item = room.items.find((entry) => entry.uid === uid);
        if (!item) return no('That item is not in the room');
        if (itemsOnTop(room, item).length > 0) return no('Clear the top of it first');
        set({
          room: { ...room, items: room.items.filter((entry) => entry.uid !== uid) },
          inventory: { ...inventory, [item.catalogId]: (inventory[item.catalogId] ?? 0) + 1 },
          queue: queue.filter((task) => task.itemUid !== uid),
        });
        return OK;
      },

      placeStoredItem: (catalogId, x, y, rotation = 0) => {
        const { room, inventory, nextId } = get();
        const owned = inventory[catalogId] ?? 0;
        if (owned < 1) return no('You do not have one in storage');
        if (!canPlace(room, { catalogId, x, y, rotation })) return no('It does not fit there');
        const { [catalogId]: _, ...others } = inventory;
        const item: PlacedItem = { uid: `i-${nextId}`, catalogId, x, y, rotation };
        set({
          inventory: owned > 1 ? { ...others, [catalogId]: owned - 1 } : others,
          nextId: nextId + 1,
          room: { ...room, items: [...room.items, item] },
        });
        return OK;
      },

      welcomeNeighbor: (now = new Date()) =>
        set((state) =>
          countTowardChallenge(
            {
              ...state,
              needs: { ...state.needs, social: clampNeed(state.needs.social + NEIGHBOR_SOCIAL) },
              gems: state.gems + neighborVisitGems(state.character),
            },
            'socialize',
            1,
            now,
          ),
        ),

      resetGame: () => set(createNewGame()),
    }),
    {
      name: SAVE_KEY,
      version: 2,
      // Version 2 has a new starter room, so the version 1 layout and its queue are dropped.
      migrate: (saved, version) => {
        if (version >= 2 || !isRecord(saved)) return saved as GameState;
        const { room: _room, queue: _queue, ...kept } = saved;
        return kept as unknown as GameState;
      },
      storage: createJSONStorage(() => storage),
      merge: (saved, current) => (saved === undefined ? current : { ...current, ...restoreSave(saved) }),
    },
  ),
);

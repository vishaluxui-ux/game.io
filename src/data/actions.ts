import type { ActionId, NeedId } from '../game/types';

export interface ActionDefinition {
  id: ActionId;
  label: string;
  /** Shown in the bubble above the character. */
  bubble: string;
  /** Seconds at 1x speed, before any work speed bonus. */
  duration: number;
  /** Total change over the whole action, applied gradually while it runs. */
  needs: Partial<Record<NeedId, number>>;
  xp: number;
}

export const ACTIONS: Record<ActionId, ActionDefinition> = {
  cook: { id: 'cook', label: 'Cook', bubble: 'Cooking Pasta 🍝', duration: 18, needs: { fun: 4 }, xp: 10 },
  eat: { id: 'eat', label: 'Eat', bubble: 'Eating 🍽️', duration: 10, needs: { hunger: 50, comfort: 4 }, xp: 2 },
  snack: { id: 'snack', label: 'Grab a snack', bubble: 'Snacking 🍎', duration: 6, needs: { hunger: 16 }, xp: 1 },
  coffee: { id: 'coffee', label: 'Brew coffee', bubble: 'Coffee break ☕', duration: 8, needs: { energy: 10, fun: 4 }, xp: 2 },
  work: { id: 'work', label: 'Work at Desk', bubble: 'Working... 💻', duration: 40, needs: { energy: -14, fun: -10 }, xp: 25 },
  read: { id: 'read', label: 'Read', bubble: 'Reading 📖', duration: 16, needs: { fun: 16, comfort: 4 }, xp: 6 },
  guitar: { id: 'guitar', label: 'Play guitar', bubble: 'Jamming 🎸', duration: 16, needs: { fun: 24 }, xp: 6 },
  sleep: { id: 'sleep', label: 'Sleep', bubble: 'Zzz... 😴', duration: 45, needs: { energy: 75, comfort: 25 }, xp: 2 },
  shower: { id: 'shower', label: 'Shower', bubble: 'Showering 🚿', duration: 14, needs: { hygiene: 65, comfort: 4 }, xp: 2 },
  toilet: { id: 'toilet', label: 'Use toilet', bubble: 'One moment 🚽', duration: 6, needs: { comfort: 14 }, xp: 1 },
  wash: { id: 'wash', label: 'Wash hands', bubble: 'Washing up 🧼', duration: 5, needs: { hygiene: 12 }, xp: 1 },
  relax: { id: 'relax', label: 'Relax', bubble: 'Relaxing 📺', duration: 20, needs: { fun: 26, comfort: 24 }, xp: 3 },
  socialize: { id: 'socialize', label: 'Call a friend', bubble: 'Chatting 💬', duration: 14, needs: { social: 35, fun: 6 }, xp: 5 },
};

import { Dices, X } from 'lucide-react';
import { ACTIONS } from '../data/actions';
import { randomCharacter } from '../data/characterOptions';
import { moodLabel, moodOf } from '../game/rules';
import { NEED_IDS } from '../game/types';
import type { GameSpeed, NeedId } from '../game/types';
import { useGameStore } from '../store/gameStore';
import { getDailyChallenge } from '../utils/dailySeed';
import { formatCash, formatClock } from '../utils/time';

/* A small working panel for Phase 2. Phase 3 replaces it with the full HUD from the mockup. */

const NEED_COLORS: Record<NeedId, string> = {
  energy: '#FACC15',
  hunger: '#FB923C',
  hygiene: '#38BDF8',
  fun: '#A78BFA',
  social: '#F472B6',
  comfort: '#34D399',
};

const SPEEDS: readonly GameSpeed[] = [1, 2, 3];

export function StatusPanel() {
  const game = useGameStore();
  const { character, needs, daily, queue } = game;
  const mood = moodOf(needs, game.buffs);
  const challenge = getDailyChallenge(daily.dateKey);

  return (
    <section className="glass w-64 p-4 text-sm" aria-label="Status">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="truncate text-base font-semibold text-white">{character.name}</h1>
        <span className="tabular-nums">{formatCash(game.cash)}</span>
      </div>
      <p className="text-cyan-300">
        {moodLabel(mood)}, {Math.round(mood)}%
      </p>
      <div className="mt-3 grid gap-1.5">
        {NEED_IDS.map((id) => (
          <div key={id} className="grid grid-cols-[4rem_1fr_1.75rem] items-center gap-2">
            <span className="capitalize">{id}</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full" style={{ width: `${needs[id]}%`, background: NEED_COLORS[id] }} />
            </div>
            <span className="text-right tabular-nums">{Math.round(needs[id])}</span>
          </div>
        ))}
      </div>

      <p className="mt-3 border-t border-white/10 pt-3 text-slate-300">
        {challenge.objective} ({daily.progress}/{challenge.target})
      </p>

      <ul className="mt-3 grid gap-1.5 empty:hidden">
        {queue.map((task) => (
          <li key={task.id} className="flex items-center justify-between rounded-lg bg-white/10 py-1 pr-1 pl-3">
            {ACTIONS[task.action].label}
            <button
              className="cursor-pointer rounded p-1 hover:bg-white/20"
              aria-label={`Cancel ${ACTIONS[task.action].label}`}
              onClick={() => game.cancelTask(task.id)}
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center gap-1.5">
        {SPEEDS.map((speed) => (
          <button
            key={speed}
            aria-pressed={game.speed === speed}
            className={`cursor-pointer rounded-lg px-2.5 py-1 ${game.speed === speed ? 'bg-cyan-300 font-semibold text-slate-900' : 'bg-white/10 hover:bg-white/20'}`}
            onClick={() => game.setSpeed(speed)}
          >
            {speed}x
          </button>
        ))}
        <span className="ml-auto tabular-nums">{formatClock(game.clockMinutes)}</span>
      </div>

      <div className="mt-3 flex gap-2">
        {!game.characterCreated && (
          <button
            className="cursor-pointer rounded-lg bg-cyan-300 px-3 py-1.5 font-semibold text-slate-900 hover:bg-cyan-200"
            onClick={() => game.saveCharacter({})}
          >
            Start Life
          </button>
        )}
        <button
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20"
          onClick={() => game.saveCharacter(randomCharacter())}
        >
          <Dices size={16} /> Randomize
        </button>
      </div>
    </section>
  );
}

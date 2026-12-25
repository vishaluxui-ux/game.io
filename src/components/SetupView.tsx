import { Dices, Flame, Gem, Wallet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ACTIONS } from '../data/actions';
import { getCareer, getTrait, randomCharacter } from '../data/characterOptions';
import { getFurniture } from '../data/furniture';
import { footprint } from '../game/grid';
import { currentStreak, levelFromXp, moodLabel, moodOf, shiftPay } from '../game/rules';
import { NEED_IDS } from '../game/types';
import type { FloorType, GameSpeed, NeedId, PlacedItem } from '../game/types';
import { useGameStore } from '../store/gameStore';
import { dayNumber, getDailyChallenge, msUntilReset } from '../utils/dailySeed';
import { formatCash, formatClock, formatCountdown, formatDayNumber } from '../utils/time';

/*
 * The Phase 1 screen: a flat plan of the room plus the live numbers, to check the store, the rules
 * and the starter data. Phase 2 replaces the plan with the isometric room, and Phase 3 the panels.
 */

const NEED_COLORS: Record<NeedId, string> = {
  energy: '#FACC15',
  hunger: '#FB923C',
  hygiene: '#38BDF8',
  fun: '#A78BFA',
  social: '#F472B6',
  comfort: '#34D399',
};

const FLOOR_COLORS: Record<FloorType, string> = {
  wood: '#5B4030',
  'kitchen-tile': '#55606B',
  'bath-tile': '#3F6672',
  deck: '#6E5A45',
};

const LAYERS = ['rug', 'solid', 'top'] as const;
const SPEEDS: readonly GameSpeed[] = [1, 2, 3];

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="glass p-4">
    <h2 className="mb-3 text-sm font-semibold text-slate-300">{title}</h2>
    {children}
  </section>
);

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr_2.25rem] items-center gap-2 text-sm">
      <span className="capitalize">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </div>
      <span className="text-right tabular-nums text-slate-300">{Math.round(value)}</span>
    </div>
  );
}

function RoomPlan({ onPick }: { onPick: (item: PlacedItem) => void }) {
  const room = useGameStore((state) => state.room);
  return (
    <svg viewBox={`-0.15 -0.15 ${room.size + 0.15} ${room.size + 0.15}`} className="w-full rounded-lg" aria-label="Room plan">
      <rect x={-0.15} y={-0.15} width={room.size + 0.15} height={0.15} fill={room.walls.alongX} />
      <rect x={-0.15} y={-0.15} width={0.15} height={room.size + 0.15} fill={room.walls.alongY} />
      {room.floor.flatMap((row, y) =>
        row.map((type, x) => (
          <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={FLOOR_COLORS[type]} stroke="#0B1220" strokeWidth={0.03} />
        )),
      )}
      {LAYERS.flatMap((layer) =>
        room.items
          .filter((item) => getFurniture(item.catalogId).layer === layer)
          .map((item) => {
            const furniture = getFurniture(item.catalogId);
            const [width, depth] = footprint(furniture, item.rotation);
            const inset = layer === 'top' ? 0.28 : 0.07;
            const usable = furniture.actions.length > 0;
            return (
              <rect
                key={item.uid}
                x={item.x + inset}
                y={item.y + inset}
                width={width - inset * 2}
                height={depth - inset * 2}
                rx={0.12}
                fill={furniture.color}
                stroke={usable ? '#67E8F9' : 'none'}
                strokeWidth={0.05}
                pointerEvents={layer === 'rug' ? 'none' : undefined}
                className={usable ? 'cursor-pointer hover:brightness-125' : undefined}
                onClick={usable ? () => onPick(item) : undefined}
              >
                <title>{furniture.name}</title>
              </rect>
            );
          }),
      )}
    </svg>
  );
}

export function SetupView() {
  const game = useGameStore();
  const [now, setNow] = useState(() => new Date());
  const [message, setMessage] = useState('Click furniture with a blue outline to queue its action.');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { character, needs, daily, queue } = game;
  const challenge = getDailyChallenge(daily.dateKey);
  const mood = moodOf(needs, game.buffs);
  const { level, into, needed } = levelFromXp(game.xp);

  const pickItem = (item: PlacedItem) => {
    const furniture = getFurniture(item.catalogId);
    const [action] = furniture.actions;
    if (!action) return;
    const result = game.queueAction(action, item.uid);
    setMessage(result.ok ? `${ACTIONS[action].label} added to the queue.` : `${result.reason}.`);
  };

  return (
    <main className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-[1fr_1.4fr_1fr]">
      <header className="glass flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm lg:col-span-3">
        <h1 className="text-lg font-bold text-white">BlockZero</h1>
        <span className="tabular-nums">
          Day {formatDayNumber(dayNumber(daily.dateKey))} • Reset in {formatCountdown(msUntilReset(now))}
        </span>
        <span className="flex items-center gap-1">
          <Flame size={16} className="text-orange-400" /> {currentStreak(game.streak, daily.dateKey)}-Day Streak
        </span>
        <span className="flex items-center gap-1 tabular-nums lg:ml-auto">
          <Wallet size={16} className="text-emerald-400" /> {formatCash(game.cash)}
        </span>
        <span className="flex items-center gap-1 tabular-nums">
          <Gem size={16} className="text-cyan-300" /> {game.gems}
        </span>
        <span className="tabular-nums">
          Level {level} ({into}/{needed} XP)
        </span>
      </header>

      <div className="grid content-start gap-4">
        <Card title="Character">
          <p className="text-lg font-semibold text-white">
            {character.name}, {character.age}
          </p>
          <p className="text-sm text-slate-300">{character.traits.map((id) => getTrait(id).name).join(' • ')}</p>
          <p className="text-sm text-slate-300">
            {getCareer(character.career).title}, {formatCash(shiftPay(character, level))} per shift
          </p>
          <div className="mt-3 flex gap-1.5" aria-label="Appearance colors">
            {[character.skinTone, character.hairColor, character.topColor, character.pantsColor].map((color, index) => (
              <span key={index} className="size-6 rounded-full border border-white/20" style={{ background: color }} />
            ))}
          </div>
          <div className="mt-4 flex gap-2 text-sm">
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
        </Card>

        <Card title={`Needs (Mood ${Math.round(mood)}%, ${moodLabel(mood)})`}>
          <div className="grid gap-2">
            {NEED_IDS.map((id) => (
              <Bar key={id} label={id} value={needs[id]} color={NEED_COLORS[id]} />
            ))}
          </div>
        </Card>
      </div>

      <Card title="Starter room plan">
        <RoomPlan onPick={pickItem} />
        <p className="mt-3 text-sm text-slate-300" role="status">
          {game.characterCreated ? message : 'Press Start Life to begin.'}
        </p>
      </Card>

      <div className="grid content-start gap-4">
        <Card title="Daily challenge">
          <p className="font-semibold text-white">{challenge.title}</p>
          <p className="mb-3 text-sm text-slate-300">{challenge.objective}</p>
          <Bar label={`${daily.progress}/${challenge.target}`} value={(daily.progress / challenge.target) * 100} color="#22D3EE" />
          <p className="mt-3 text-sm text-slate-300">
            {daily.completed ? 'Completed. Reward paid: ' : 'Reward: '}
            {formatCash(challenge.reward.cash)}, {challenge.reward.gems} gems, {challenge.reward.xp} XP
          </p>
        </Card>

        <Card title={`Action queue (${formatClock(game.clockMinutes)})`}>
          <div className="mb-3 flex gap-2 text-sm">
            {SPEEDS.map((speed) => (
              <button
                key={speed}
                aria-pressed={game.speed === speed}
                className={`cursor-pointer rounded-lg px-3 py-1 ${game.speed === speed ? 'bg-cyan-300 font-semibold text-slate-900' : 'bg-white/10 hover:bg-white/20'}`}
                onClick={() => game.setSpeed(speed)}
              >
                {speed}x
              </button>
            ))}
          </div>
          {queue.length === 0 && <p className="text-sm text-slate-300">Nothing queued.</p>}
          <ul className="grid gap-2 text-sm">
            {queue.map((task) => (
              <li key={task.id} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5">
                <span>{task.status === 'active' ? ACTIONS[task.action].bubble : ACTIONS[task.action].label}</span>
                <span className="flex items-center gap-2 tabular-nums">
                  {Math.round((task.elapsed / task.duration) * 100)}%
                  <button
                    className="cursor-pointer rounded p-0.5 hover:bg-white/20"
                    aria-label={`Cancel ${ACTIONS[task.action].label}`}
                    onClick={() => game.cancelTask(task.id)}
                  >
                    <X size={14} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate-300">Fresh meals ready: {game.freshMeals}</p>
        </Card>
      </div>
    </main>
  );
}

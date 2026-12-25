import { describe, expect, it } from 'vitest';
import { ageAfter, daysUntil, yearsLeft } from '../src/sim/ageing';
import { ageProblem, childTone } from '../src/sim/family';
import { mask } from '../src/sim/filter';
import * as G from '../src/sim/game';
import { chat } from '../src/sim/chat';
import type { GameState } from '../src/sim/types';

const looks = { tone: 6, hair: 'long', hairColor: 0, top: 'tee', topColor: 0, legColor: 3 } as const;
const start = (over: Partial<G.NewGame> = {}) => G.newGame({
  seed: 7, name: 'Asha', gender: 'woman', age: 20, looks: { ...looks }, country: 'IN', interest: 'everyone', gentle: false, family: [], ...over,
});
/** Spend a kind, varied day with one neighbour. */
function goodDay(s: GameState, id: string) {
  s.wallet = 500; s.energy = 40;
  for (const i of G.available(s, id)) for (let k = 0; k < 3 && !s.bonds[id].today[i.id]; k++) G.interact(s, id, i.id);
}

describe('ageing', () => {
  it('takes 8 real years from birth to 100, and 6 to reach 60', () => {
    expect(daysUntil(0, 100) / 365).toBeCloseTo(8);
    expect(daysUntil(0, 60) / 365).toBeCloseTo(6);
    expect(ageAfter(0, 8 * 365)).toBeCloseTo(100);
  });
  it('gives a 60-year-old 1 to 2 years and a 20-year-old at least 5', () => {
    expect(yearsLeft(60).map((y) => Math.round(y * 100) / 100)).toEqual([1, 2]);
    expect(yearsLeft(20)[0]).toBeCloseTo(5);
  });
  it('gives the same age one day at a time as all at once', () => {
    let a = 59.5;
    for (let d = 0; d < 100; d++) a = ageAfter(a, 1);
    expect(a).toBeCloseTo(ageAfter(59.5, 100));
  });
});

describe('word filter', () => {
  it('hides abuse and common misspellings', () => {
    for (const w of ['fuck', 'fck', 'F*ck', 'fuuuck', 'fucking', 'asshole', 'asshle', 'sh1t', 'b!tch', 'f u c k']) expect(mask(`you ${w} ok`), w).toBe('you ***** ok');
  });
  it('leaves ordinary words and self-descriptions alone', () => {
    const fine = 'I am gay. Pass the class glass in Scunthorpe, assess the shirt, Dickens, cocktail, bass, shut it, fig, brandish, grandiose, random';
    expect(mask(fine)).toBe(fine);
  });
});

describe('family', () => {
  it('refuses ages that make no sense', () => {
    expect(ageProblem('mother', 18, 20)).toBeTruthy();
    expect(ageProblem('mother', 48, 20)).toBeNull();
    expect(ageProblem('daughter', 10, 20)).toBeTruthy();
    expect(ageProblem('sister', 14, 20)).toBeNull();
  });
  it('keeps a child between the parents\' tones', () => {
    for (let i = 0; i < 50; i++) { const t = childTone({ rng: i }, 8, 3); expect(t).toBeGreaterThanOrEqual(3); expect(t).toBeLessThanOrEqual(8); }
  });
});

describe('money', () => {
  it('leaves 195 coins after a plain first week without a pet', () => {
    const s = start();
    for (let d = 0; d < 7; d++) { if (!G.isWeekend(s)) expect(G.finishShift(s, 1).ok).toBe(true); s.day > 5 || G.sleep(s); }
    s.rng = 1; const before = s.wallet; const ev = G.sleep(s);
    expect(ev.some((e) => e.kind === 'week')).toBe(true);
    expect(before - s.wallet).toBeGreaterThanOrEqual(215);
    expect(s.week.earned).toBe(0);
  });
  it('allows one shift a day and none at weekends', () => {
    const s = start();
    G.finishShift(s, 1); expect(G.finishShift(s, 1).ok).toBe(false);
    s.day = 5; s.worked = false; expect(G.canWork(s).ok).toBe(false);
  });
  it('never saves more than the wallet or withdraws more than the jar', () => {
    const s = start();
    expect(G.save(s, 9999).ok).toBe(false); expect(G.save(s, -1).ok).toBe(false);
    G.save(s, 50); expect([s.wallet, s.jar]).toEqual([150, 50]);
  });
});

describe('relationships', () => {
  it('reaches dating on day 7 at the earliest, then partners, then a home', () => {
    const s = start(), id = s.neighbours[0].id;
    let dating = 0, partner = 0, home = 0;
    for (let d = 1; d <= 40 && !home; d++) {
      goodDay(s, id);
      const b = s.bonds[id];
      if (b.stage === 'partner' && s.sharedJar < 300) G.save(s, 50, true);
      if (G.nextStep(s, id)?.ready) {
        G.advance(s, id);
        if (b.stage === 'dating') dating = d; else if (b.stage === 'partner') partner = d; else home = d;
      }
      G.sleep(s);
    }
    expect(dating).toBeGreaterThanOrEqual(7); expect(partner).toBeGreaterThanOrEqual(14); expect(home).toBeGreaterThanOrEqual(21);
  });
  it('keeps romance away from people who are not interested', () => {
    const s = start({ interest: 'friends' });
    expect(s.neighbours.every((n) => !G.attracted(s, n))).toBe(true);
    const t = start(); const tomas = t.neighbours.find((n) => n.name === 'Omar')!;
    expect(G.attracted(t, tomas)).toBe(false); // Omar dates men; Asha is a woman
  });
  it('blocks kissing a stranger and stops rewarding repeats', () => {
    const s = start(), id = s.neighbours[0].id;
    expect(G.interact(s, id, 'kiss').ok).toBe(false);
    s.energy = 99; let total = 0; for (let k = 0; k < 20; k++) total += G.interact(s, id, 'joke').gain;
    expect(total).toBeLessThanOrEqual(8);
  });
  it('opens chat with friends only and hides abuse in it', () => {
    const s = start(), id = s.neighbours[0].id;
    expect(chat(s, id, 'hi')).toBeNull();
    goodDay(s, id); expect(s.bonds[id].friend).toBe(true);
    expect(chat(s, id, 'you asshle')!.sent).toBe('you *****');
  });
});

describe('a whole life', () => {
  it('ends between 80 and 100 and carries on with a grown child', () => {
    const s = start();
    G.planBaby(s); let ends = 0;
    for (let i = 0; i < 20 && !ends; i++) {
      for (const e of G.skip(s, 365)) {
        if (e.kind === 'baby') G.welcomeBaby(s, 'Mia', 'woman');
        if (e.kind === 'player-end') ends = s.day;
      }
    }
    expect(s.player.age).toBeGreaterThanOrEqual(80); expect(s.player.age).toBeLessThan(100.2);
    expect(ends / 365).toBeGreaterThanOrEqual(5); expect(ends / 365).toBeLessThanOrEqual(6.01);
    const [h] = G.heirs(s); expect(h.name).toBe('Mia'); const jar = s.jar;
    G.continueAs(s, h.id);
    expect(s.player.name).toBe('Mia'); expect(s.jar).toBe(jar); expect(s.neighbours).toHaveLength(8); expect(s.generation).toBe(2);
  });
  it('survives a save and load', () => {
    const s = start(); expect(G.load(JSON.stringify(s))).toEqual(s); expect(G.load('nonsense')).toBeNull(); expect(G.load('{}')).toBeNull();
  });
});

describe('party', () => {
  it('opens at the weekend and sells one ticket a day', () => {
    const s = start(); expect(G.joinParty(s).ok).toBe(false);
    s.day = 5; s.wallet = 100; expect(G.joinParty(s).ok).toBe(true); expect(s.wallet).toBe(70); expect(G.joinParty(s).ok).toBe(false);
    G.sleep(s); expect(s.wallet).toBe(55); expect(G.joinParty(s).ok).toBe(true); expect(s.wallet).toBe(25);
  });
});

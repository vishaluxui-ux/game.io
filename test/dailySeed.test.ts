import { expect, test } from 'vitest';
import { CHALLENGE_TEMPLATES } from '../src/data/challenges';
import { dayNumber, getDailyChallenge, msUntilReset, utcDateKey } from '../src/utils/dailySeed';
import { formatCountdown } from '../src/utils/time';

const keyAfter = (days: number) => utcDateKey(new Date(Date.UTC(2026, 11, 25 + days)));

test('the day changes at midnight UTC, whatever the local time zone', () => {
  expect(utcDateKey(new Date('2026-12-25T23:59:59Z'))).toBe('20261225');
  expect(utcDateKey(new Date('2026-12-26T00:30:00+05:30'))).toBe('20261225');
  expect(utcDateKey(new Date('2026-12-26T05:30:00+05:30'))).toBe('20261226');
});

test('day numbers count up from launch, across the new year', () => {
  expect(dayNumber('20261225')).toBe(1);
  expect(dayNumber('20270101')).toBe(8);
});

test('the reset countdown runs to midnight UTC', () => {
  expect(formatCountdown(msUntilReset(new Date('2026-12-25T21:30:15Z')))).toBe('02:29:45');
});

test('the same date always gives the same challenge', () => {
  expect(getDailyChallenge('20261225')).toEqual(getDailyChallenge('20261225'));
});

test('a year of dates uses every challenge', () => {
  const seen = new Set(Array.from({ length: 365 }, (_, i) => getDailyChallenge(keyAfter(i)).templateId));
  expect(seen.size).toBe(CHALLENGE_TEMPLATES.length);
});

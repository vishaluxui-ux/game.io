const pad = (value: number) => String(value).padStart(2, '0');

/** Milliseconds as HH:MM:SS, for the daily reset countdown. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

/** Minutes since midnight as a 24-hour game clock, such as 08:05. */
export function formatClock(minutes: number): string {
  const total = Math.floor(minutes);
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

export function formatDayNumber(day: number): string {
  return `#${String(day).padStart(3, '0')}`;
}

export function formatCash(amount: number): string {
  return `$${Math.floor(amount).toLocaleString('en-US')}`;
}

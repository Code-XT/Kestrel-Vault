const DAY = 24 * 60 * 60 * 1000;

/** "MM/YY" or "MM/YYYY" → end of that month (local time), or null. */
export function parseCardExpiry(value: string): Date | null {
  const m = value.trim().match(/^(\d{1,2})\s*\/\s*(\d{2}|\d{4})$/);
  if (!m) return null;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return null;
  const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
  // Day 0 of the next month = last day of this month; valid through 23:59.
  return new Date(year, month, 0, 23, 59, 59);
}

/** "YYYY-MM-DD" with optional " HH:mm" (also accepts 'T' and '.' or '/' separators). */
export function parseDateTime(value: string): Date | null {
  const m = value
    .trim()
    .match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2})[:.](\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), h ? Number(h) : 0, mi ? Number(mi) : 0);
  // Reject roll-overs like 2026-02-31.
  if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return null;
  if (h && (Number(h) > 23 || Number(mi) > 59)) return null;
  return date;
}

export function hasTime(value: string): boolean {
  return /[ T]\d{1,2}[:.]\d{2}$/.test(value.trim());
}

export type ExpiryStatus = 'expired' | 'expiring' | 'valid';

export function expiryStatus(expiresAt: Date, now = new Date(), warnDays = 60): ExpiryStatus {
  const diff = expiresAt.getTime() - now.getTime();
  if (diff < 0) return 'expired';
  if (diff <= warnDays * DAY) return 'expiring';
  return 'valid';
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Calendar-day difference (b - a), ignoring time of day. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}

export type EventStatus = 'past' | 'now' | 'today' | 'soon' | 'later';

/**
 * Where a ticket's event sits relative to now. "now" covers a short window
 * after the start so a ticket doesn't vanish into "past" while you're boarding.
 */
export function eventStatus(when: Date, now = new Date(), graceMinutes = 180): EventStatus {
  const diff = when.getTime() - now.getTime();
  if (diff < -graceMinutes * 60_000) return 'past';
  if (diff <= 0) return 'now';
  const days = dayDiff(now, when);
  if (days === 0) return 'today';
  if (days <= 7) return 'soon';
  return 'later';
}

/** Short human label: "Today", "Tomorrow", "In 3 days", "Yesterday", "2 weeks ago"… */
export function relativeDay(when: Date, now = new Date()): string {
  const days = dayDiff(now, when);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  const abs = Math.abs(days);
  let span: string;
  if (abs < 14) span = `${abs} days`;
  else if (abs < 60) span = `${Math.round(abs / 7)} weeks`;
  else if (abs < 730) span = `${Math.round(abs / 30)} months`;
  else span = `${Math.round(abs / 365)} years`;
  return days > 0 ? `In ${span}` : `${span} ago`;
}

export function formatDate(d: Date, opts: { year?: boolean } = {}): string {
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(opts.year ? { year: 'numeric' } : {}),
  });
}

export function formatTime(d: Date): string {
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function formatMonthYear(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

// ---- pickers ----------------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Storage form for `date` fields: YYYY-MM-DD. */
export function toDateValue(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Storage form for `datetime` fields: YYYY-MM-DD, plus " HH:mm" when a time is set. */
export function toDateTimeValue(d: Date, time: { hour: number; minute: number } | null): string {
  return time ? `${toDateValue(d)} ${pad2(time.hour)}:${pad2(time.minute)}` : toDateValue(d);
}

/** Storage form for card expiry: MM/YY. `month` is 1–12. */
export function toExpiryValue(month: number, year: number): string {
  return `${pad2(month)}/${pad2(year % 100)}`;
}

/**
 * Weeks of a month for a calendar grid, Monday first. Days outside the month
 * are null so the grid keeps its columns. `month` is 0–11.
 */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
